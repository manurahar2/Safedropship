/**
 * The live-search job runner used by `api/live-search.ts`.
 *
 * Twelve suppliers are searched for one keyword, each through the route that
 * actually answers for it:
 *
 * - AliExpress, Alibaba, Banggood, LightInTheBox and 1688 publish their keyword
 *   results as normal pages, which the public text reader returns in full.
 * - Made-in-China is read by the server directly, because the site sends no CORS
 *   header and only its own HTML carries the prices.
 * - DHgate, CJ Dropshipping, Temu, Global Sources, Spocket and Zendrop answer an
 *   automated read with a CAPTCHA or a login wall. For those, the public search
 *   index is asked for pages on that supplier's own domain, and the rows point at
 *   those real supplier pages.
 *
 * Nothing here invents a product: every row is a page the supplier published, and
 * a supplier that cannot be read reports why instead of filling the list.
 */

import { fetchWithTimeout } from './_http.js'
import { cacheKeyFor, prewarmed, readCached, TTL_SEARCH, TTL_TRENDING, writeCached } from './_liveCache.js'
import {
  dedupeRows, FALLBACK_INDEX_ROUTES, hydrateRow, hydrationTargets, INDEX_ROUTES, indexRowTitle, parseProductDetail,
  parseSearchIndex, parseSupplierPage, supplierForUrl, tidyIndexTitle,
  type IndexEntry, type IndexRoute, type LiveRow, type LiveSupplierName,
} from './_liveParse.js'

const READER = 'https://r.jina.ai/'
/** Set once the reader answers 402 (the key has no credit left) or 401, so the
 *  rest of this run reads on the free allowance instead of failing every page. */
let readerKeySpent = false
/** Deployments with a reader key get a far higher read allowance; without one the
 *  free tier still answers, just slower and with the occasional dropped page. */
const readerKey = () => (readerKeySpent ? '' : process.env.JINA_API_KEY?.trim() ?? '')

/** True when this deployment reads supplier pages with its own reader key. */
export const readerKeyConfigured = () => Boolean(readerKey())

export type LiveSearchOptions = {
  q: string
  supplier?: LiveSupplierName | 'all'
  trending?: boolean
  /** Ship-to market a seller is selling into. `all` = worldwide default. */
  market?: string
  /** Read the supplier pages again instead of replaying the cache or the
   *  bundled snapshot (what “Refresh results” and the prewarm script ask for). */
  force?: boolean
}

export type LiveSearchStatus = {
  supplier: LiveSupplierName
  count: number
  ok: boolean
  message: string
}

export type LiveSearchPayload = {
  items: LiveRow[]
  statuses: LiveSearchStatus[]
  pagesRead: number
  source: 'server'
  /** When the rows were read, if this reply came from the shared cache. */
  cachedAt?: number
  /** Which store answered: this instance's cache, or the bundled snapshot. */
  cachedFrom?: 'instance' | 'prewarm'
}

type PageJob = {
  kind: 'page'
  supplier: LiveSupplierName
  url: string
  /** Read the site's own HTML (server-only); otherwise read through the reader. */
  direct?: boolean
  /** Tried when the first address yields nothing for the keyword. */
  retryUrl?: string
}

type Job = PageJob

const INDEX_LIMIT = 12
/** Suppliers whose product page an automated read can still render, in the order
 *  their pages are tried. DHgate and CJ answer with a security check, so on a broad
 *  search their reads would only spend the budget; they are tried when the search
 *  is scoped to them. */
const HYDRATE_READABLE: LiveSupplierName[] = ['Spocket', 'Zendrop']
const HYDRATE_ORDER: LiveSupplierName[] = [...HYDRATE_READABLE, 'DHgate', 'CJ Dropshipping']
/** The free reader allows about twenty reads a minute and one broad search already
 *  spends most of them, so only a few product pages are read — with a deployment
 *  key there is more room, and a repeat search answers from the cache. */
const hydrateLimit = () => (readerKey() ? 10 : 4)

const slug = (term: string) => encodeURIComponent(term.trim().toLowerCase().replace(/\s+/g, '-'))
const plus = (term: string) => encodeURIComponent(term.trim())

/** Market -> AliExpress ship-to locale. Markets AliExpress cannot localize
 *  fall back to the plain .us page (Europe uses its regional storefront). */
const MARKET_LOCALE: Record<string, string> = {
  USA: 'aliexpress.us',
  UK: 'aliexpress.co.uk',
  Canada: 'aliexpress.ca',
  Australia: 'aliexpress.com.au',
  Europe: 'aliexpress.eu',
}
const marketOf = (options: LiveSearchOptions) => options.market?.trim() || 'all'
const marketHost = (options: LiveSearchOptions) => MARKET_LOCALE[marketOf(options)] ?? 'aliexpress.us'
/** Country hint jodta hai taaki index-backed suppliers local listings laayen. */
const marketTerm = (term: string, options: LiveSearchOptions) => {
  const market = marketOf(options)
  if (!term.trim() || market === 'all') return term
  return `${term} ${market}`
}

const aliExpressUrl = (term: string, page: number, options?: LiveSearchOptions) =>
  `https://www.${options ? marketHost(options) : 'aliexpress.us'}/w/wholesale-${slug(term)}.html?page=${page}`

const banggoodUrl = (term: string) =>
  `https://www.banggood.com/search/${slug(term)}.html`

/** 1688 publishes an English product search that its own readers can reach. */
const wholesale1688Url = (term: string) =>
  `https://www.1688.com/en/product-search/${slug(term)}.html`

const lightInTheBoxUrl = (term: string) =>
  `https://www.lightinthebox.com/search?q=${plus(term)}`

/** Made-in-China's keyword page: /hot-china-products/Phone_Case.html */
function madeInChinaUrl(term: string): string {
  const words = term.trim().split(/\s+/).filter(Boolean)
  const clean = words.every(word => /^[a-z0-9-]+$/i.test(word))
  if (!clean) return `https://www.made-in-china.com/productdirectory.do?word=${plus(term)}`
  const path = words.map(word => word[0].toUpperCase() + word.slice(1).toLowerCase()).join('_')
  return `https://www.made-in-china.com/products-search/hot-china-products/${path}.html`
}

const TRENDING_TERMS = ['wireless earbuds', 'phone accessories', 'kitchen gadgets']

/**
 * The jobs for one request. Cheap, broad reads come first so a search that runs
 * long still answers for every supplier it can; the deepest page walks come last.
 */
function planFor(options: LiveSearchOptions): Job[] {
  const keyword = options.q.trim()
  const supplier = options.supplier ?? 'all'
  const trending = options.trending ?? !keyword
  const wants = (name: LiveSupplierName) => supplier === 'all' || supplier === name
  const term = trending ? TRENDING_TERMS[0] : keyword

  const jobs: Job[] = []
  const pushPage = (job: PageJob) => {
    if (!jobs.some(existing => existing.kind === 'page' && existing.url === job.url)) jobs.push(job)
  }

  /* One page of the sources that publish full keyword results. */
  if (wants('AliExpress')) pushPage({ kind: 'page', supplier: 'AliExpress', url: aliExpressUrl(term, 1, options) })
  if (wants('Alibaba')) pushPage({ kind: 'page', supplier: 'Alibaba', url: `https://www.alibaba.com/trade/search?SearchText=${plus(term)}` })
  if (wants('Banggood')) pushPage({ kind: 'page', supplier: 'Banggood', url: banggoodUrl(term) })
  if (wants('1688')) pushPage({ kind: 'page', supplier: '1688', url: wholesale1688Url(term) })
  if (wants('LightInTheBox')) pushPage({ kind: 'page', supplier: 'LightInTheBox', url: lightInTheBoxUrl(term) })
  /* Made-in-China is read as raw HTML and only its own page carries its prices,
     so it belongs in the first wave rather than at the tail of the run. */
  if (wants('Made-in-China')) {
    pushPage({
      kind: 'page',
      supplier: 'Made-in-China',
      url: madeInChinaUrl(term),
      direct: true,
      retryUrl: `https://www.made-in-china.com/productdirectory.do?word=${plus(term)}`,
    })
  }

  /* Deeper walks, only once every supplier has had its first page. */
  if (!trending) {
    if (wants('AliExpress')) pushPage({ kind: 'page', supplier: 'AliExpress', url: aliExpressUrl(term, 2, options) })
    if (wants('Alibaba')) pushPage({ kind: 'page', supplier: 'Alibaba', url: `https://www.alibaba.com/trade/search?SearchText=${plus(term)}&page=2` })
  }

  return jobs
}

/** Reads one address: the site directly when allowed, the reader otherwise. */
async function readPage(url: string, direct: boolean | undefined, timeout: number, signal?: AbortSignal): Promise<string> {
  if (direct) {
    const response = await fetchWithTimeout(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      ...(signal ? { signal } : {}),
    }, timeout)
    if (!response.ok) throw new Error(`the site answered ${response.status}`)
    return await response.text()
  }
  const key = readerKey()
  const base: Record<string, string> = {
    Accept: 'text/plain',
  }
  /* A key with no credit left answers 402 for every read. The free allowance
     still reads the page, so the key is dropped for the rest of the run rather
     than reporting all twelve suppliers as unread. */
  let response = key
    ? await fetchWithTimeout(`${READER}${url}`, { headers: { ...base, Authorization: `Bearer ${key}` }, ...(signal ? { signal } : {}) }, timeout)
    : undefined
  if (!response || response.status === 401 || response.status === 402) {
    if (response) readerKeySpent = true
    response = await fetchWithTimeout(`${READER}${url}`, { headers: base, ...(signal ? { signal } : {}) }, timeout)
  }
  if (response.status === 429) throw new Error('the reader is busy — press Refresh results in a minute')
  if (!response.ok) throw new Error(`the reader answered ${response.status}`)
  const body = await response.text()
  /* The reader sometimes reports a refused fetch inside a 200 body
     (`{"code":403,…}`); treating that as a page would only look like an empty
     keyword, so it is raised as the read error it is. */
  const failure = /^\s*\{\s*"code"\s*:\s*(\d{3})\s*,/.exec(body.slice(0, 200))
  if (failure) throw new Error(`the reader answered ${failure[1]}`)
  return body
}

/**
 * Reads one product page the quickest way it can answer. The site's own HTML
 * lands in a second when it answers a server at all, so it races the reader and
 * the first reply that carries products is used; the slower read is cancelled
 * instead of holding the grid back. A blocked site read costs nothing, while the
 * reader has a per-minute allowance, so no quota is spent on the race.
 */
async function readFast(
  supplier: LiveSupplierName,
  url: string,
  timeout: number,
  directOnly = false,
): Promise<{ text: string; rows: LiveRow[] }> {
  if (directOnly) {
    const text = await readPage(url, true, timeout)
    return { text, rows: parseSupplierPage(supplier, text) }
  }
  const controller = new AbortController()
  try {
    const direct = readPage(url, true, Math.min(timeout, 6000), controller.signal)
      .then(text => ({ text, rows: parseSupplierPage(supplier, text) }))
      .catch(() => null)
    const reader = readPage(url, false, timeout, controller.signal)
      .then(text => ({ text, rows: parseSupplierPage(supplier, text) }))
    /* The first reply with products wins; the other read is cancelled. */
    return await Promise.race([
      direct.then(result => (result && result.rows.length > 0 ? result : reader)),
      reader,
    ])
  } finally {
    controller.abort()
  }
}

/** A stable id for an address the index returned, so the card keeps its identity. */
function urlId(url: string): string {
  let hash = 2166136261
  for (let index = 0; index < url.length; index += 1) {
    hash ^= url.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

type Outcome = { supplier: LiveSupplierName; rows: LiveRow[]; error: string; collections?: boolean }

/**
 * Reads the suppliers whose own search answers with a CAPTCHA — and any supplier
 * whose own page returned nothing — through the search index. With a reader key
 * each supplier gets one site-limited query from the search API; without a key
 * the wave falls back to one public-index query that names every domain.
 */
async function runIndexWave(
  term: string,
  suppliers: LiveSupplierName[],
  rows: LiveRow[],
  deadline: number,
  options?: LiveSearchOptions,
): Promise<Outcome[]> {
  const covered = new Set(rows.map(row => row.supplier))
  const targets = suppliers
    .filter(name => !covered.has(name))
    .map(name => ({ name, route: INDEX_ROUTES[name] ?? FALLBACK_INDEX_ROUTES[name] }))
    .filter((target): target is { name: LiveSupplierName; route: IndexRoute } => Boolean(target.route))
  if (targets.length === 0 || !term.trim() || Date.now() + 6000 > deadline) return []

  /* Market-scoped term: index-backed suppliers (jo apni page-age se nahi
     padhe jaate) country hint ke saath local listings laate hain. */
  const scopedTerm = options ? marketTerm(term, options) : term
  /* With a reader key the index is asked once per supplier, limited to that
     supplier's own site: the search API is the only index that answers a server
     read now, and `X-Site` keeps each answer to the one domain. Three run at a
     time so the whole wave still lands inside the search budget. */
  const key = readerKey()
  if (key) {
    const outcomes: Outcome[] = []
    for (let start = 0; start < targets.length; start += 3) {
      if (Date.now() + 5000 > deadline) break
      const batch = targets.slice(start, start + 3)
      const answers = await Promise.all(batch.map(target =>
        readSearchApi(scopedTerm, target.route.host, key, deadline).catch(() => [] as IndexEntry[])))
      batch.forEach((target, index) => outcomes.push(indexOutcome(target, answers[index], term)))
    }
    /* A supplier left out by the budget still gets a status line. */
    targets.forEach(target => {
      if (!outcomes.some(outcome => outcome.supplier === target.name)) {
        outcomes.push({ supplier: target.name, rows: [], error: 'the search ran out of time' })
      }
    })
    return outcomes
  }

  const hosts = targets.map(target => target.route.host)
  const query = hosts.length > 1
    ? `${scopedTerm} (${hosts.map(host => `site:${host}`).join(' OR ')})`
    : `site:${hosts[0]} ${scopedTerm}`

  const combined = await readIndexQuery(query, deadline)
  const outcomes = targets.map(target => indexOutcome(target, combined, term))

  /* The combined query covers most suppliers, but a big OR list drowns the
     quieter domains, so every supplier it missed gets its own query — four at a
     time, and only while there is budget left, so the run still finishes. */
  const missed = targets.filter((_, index) => outcomes[index].rows.length === 0)
  for (let start = 0; start < missed.length; start += 4) {
    if (Date.now() + 5000 > deadline) break
    const batch = missed.slice(start, start + 4)
    await Promise.all(batch.map(async target => {
      const entries = await readIndexQuery(`site:${target.route.host} ${scopedTerm}`, deadline)
      const answer = indexOutcome(target, entries, term)
      if (answer.rows.length > 0) outcomes[targets.indexOf(target)] = answer
    }))
  }

  return outcomes
}

const SEARCH_API = 'https://s.jina.ai/'

/**
 * The reader's own search endpoint. It answers from the reader key the page
 * reads already use, from the reader's own address, so it is not throttled the
 * way the public index pages are: DuckDuckGo answers a datacentre read with 202
 * and Brave with 429, and both of those go through the same refusal.
 */
async function readSearchApi(query: string, site: string, key: string, deadline: number): Promise<IndexEntry[]> {
  const left = Math.min(14_000, deadline - Date.now())
  if (left < 4000) return []
  const response = await fetchWithTimeout(`${SEARCH_API}${encodeURIComponent(query)}`, {
    headers: {
      Authorization: `Bearer ${key}`,
      Accept: 'application/json',
      /* Titles and addresses only: the page content is not needed to build a
         card, and leaving it out makes the answer land in about a second. */
      'X-Respond-With': 'no-content',
      'X-Site': site,
    },
  }, left)
  /* A key with no credit left answers 402: the run keeps going on the public
     index pages instead, so this is not raised as a supplier failure. */
  if (response.status === 401 || response.status === 402) {
    readerKeySpent = true
    return []
  }
  if (!response.ok) throw new Error(`the search index answered ${response.status}`)
  const body = await response.json() as { data?: { title?: string; description?: string; url?: string }[] }
  const results = Array.isArray(body?.data) ? body.data : []
  return results.flatMap(result => {
    const raw = (result.url ?? '').trim()
    if (!raw) return []
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw.replace(/^\/+/, '')}`
    return [{ title: (result.title ?? '').trim(), url, snippet: (result.description ?? '').trim(), price: 0 }]
  })
}

/**
 * Reads one public-index query. The reader's search endpoint is asked first;
 * the public index pages are kept as an unkeyed fallback, Startpage through the
 * reader before DuckDuckGo's own HTML (which now refuses most datacentre reads).
 */
async function readIndexQuery(query: string, deadline: number): Promise<IndexEntry[]> {
  let entries: IndexEntry[] = []
  const key = readerKey()
  if (key) {
    const site = /site:(\S+?)(?:\s|$)/.exec(query)?.[1]
    try {
      entries = await readSearchApi(query, site ?? '', key, deadline)
      if (entries.length > 0) return entries
    } catch {
      /* The next route, or the supplier is reported as unread. */
    }
  }
  for (const endpoint of [
    `https://r.jina.ai/https://www.startpage.com/sp/search?query=${encodeURIComponent(query)}`,
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
    `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`,
  ]) {
    if (Date.now() + 5000 > deadline) break
    /* The index answers a plain server read in about a second, which costs no
       reader allowance, so it is asked directly first and through the reader
       only when the direct read is blocked or empty. */
    const routes = endpoint.startsWith(READER) ? [false] : [true, false]
    for (const direct of routes) {
      try {
        const text = await readPage(endpoint, direct, 6000)
        entries = parseSearchIndex(text)
        if (entries.length > 0) return entries
      } catch {
        /* The next route, or the supplier is reported as unread. */
      }
    }
  }
  return entries
}

/** Turns one supplier's share of an index answer into rows. */
function indexOutcome(
  target: { name: LiveSupplierName; route: IndexRoute },
  entries: IndexEntry[],
  term: string,
): Outcome {
  const mine = entries.filter(entry => supplierForUrl(entry.url) === target.name)
  const found: LiveRow[] = []
  for (const entry of mine) {
    if (!target.route.product.test(entry.url)) continue
    /* A page title that only names the shop is replaced by the words in the
       product address; an id-only address keeps a plain product label. */
    const title = indexRowTitle(target.name, entry.title, entry.url)
    if (!title) continue
    found.push({ id: urlId(entry.url), title, image: '', price: entry.price, url: entry.url, supplier: target.name })
    if (found.length >= INDEX_LIMIT) break
  }
  if (found.length > 0) return { supplier: target.name, rows: found, error: '' }

  /* No single product indexed for this keyword: the supplier's own keyword page
     is still a real page on its site and leads to exactly those products. */
  const keywordPages = mine.filter(entry => target.route.keyword.test(entry.url))
  if (keywordPages.length > 0) {
    return {
      supplier: target.name,
      error: '',
      collections: true,
      rows: keywordPages.slice(0, 6).map(entry => ({
        id: urlId(entry.url),
        title: tidyIndexTitle(entry.title) || `${term} on ${target.name}`,
        image: '',
        price: 0,
        url: entry.url,
        supplier: target.name,
        collection: true,
      })),
    }
  }

  return {
    supplier: target.name,
    rows: [],
    error: entries.length === 0
      ? 'this supplier blocks automated reads, and no search index answered for it'
      : `the search index has no ${target.name} page for this keyword`,
  }
}

/**
 * Reads one page job, retrying once: the free reader intermittently answers a
 * short “Maintaining” body instead of the page, and a retry is cheap next to
 * losing a whole page of products.
 */
async function runPageJob(job: PageJob, deadline: number): Promise<Outcome> {
  const addresses = [job.url, ...(job.retryUrl ? [job.retryUrl] : [])]
  let lastError = ''

  for (const address of addresses) {
    /* A 429 from the free reader clears in a few seconds, so one patient retry
       recovers the page instead of reporting the supplier as unread. */
    for (const gap of [0, 1200]) {
      if (Date.now() > deadline) return { supplier: job.supplier, rows: [], error: 'the search ran out of time' }
      if (gap) await new Promise(resolve => setTimeout(resolve, gap))
      try {
        /* A tight budget per address: the first products paint from whichever
           route answers, and a stalled page cannot hold the whole grid back.
           The reader renders AliExpress in about twenty seconds on a cold read,
           so the cap sits above that instead of cutting a page that would land. */
        const left = Math.max(4000, deadline - Date.now())
        const { text, rows } = await readFast(job.supplier, address, Math.min(24_000, left), job.direct)
        if (rows.length > 0) return { supplier: job.supplier, rows, error: '' }
        /* Only a busy reader is worth another read: an empty answer will be the
           same next time, and the index fallback covers it instead. */
        const busy = /maintaining|under maintenance/i.test(text.slice(0, 400))
        lastError = busy
          ? 'the reader was busy — press Refresh results in a moment'
          : 'the supplier returned no products for this keyword'
        if (busy) continue
        /* Amazon answers a datacentre read with a bot page for some keywords and
           the real list for the next one, so its first empty page earns a retry. */
        return { supplier: job.supplier, rows: [], error: lastError }
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'the supplier did not answer'
        /* A busy reader, a reset socket, a temporary 5xx from the storefront and a
           read that used its cap are all worth one more try; an honest 4xx from
           the site is not. */
        if (!/busy|429|abort|timeout|timed out|fetch failed|econn|socket|50[234]/i.test(lastError)) {
          return { supplier: job.supplier, rows: [], error: lastError }
        }
      }
    }
  }
  return { supplier: job.supplier, rows: [], error: lastError || 'the supplier did not answer' }
}

/**
 * Reads the product pages behind the rows the public index returned, so a card
 * shows the page's own price and photo instead of the placeholder. It has its own
 * small budget and leaves any page that answers with a security check exactly as
 * the index returned it.
 */
async function hydrateIndexRows(rows: LiveRow[], deadline: number, scoped?: LiveSupplierName): Promise<LiveRow[]> {
  const targets = hydrationTargets(rows, scoped ? HYDRATE_ORDER : HYDRATE_READABLE, hydrateLimit())
  if (targets.length === 0) return rows

  const filled = new Map<string, LiveRow>()
  /* Set once the reader says it is out of allowance: it applies to the whole
     address, so spending the rest of the budget on it would only lose reads. */
  let outOfReads = false
  let cursor = 0
  await Promise.all(Array.from({ length: Math.min(2, targets.length) }, async () => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= targets.length || outOfReads) return
      const row = targets[index]
      for (const pause of [0, 1500]) {
        if (pause) {
          if (Date.now() + pause + 3000 > deadline) return
          await new Promise(resolve => setTimeout(resolve, pause))
        }
        const left = deadline - Date.now()
        if (left < 3000 || outOfReads) return
        try {
          const text = await readPage(row.url, false, Math.min(7000, left))
          const detail = parseProductDetail(row.supplier, text)
          if (detail) filled.set(row.url, hydrateRow(row, detail))
          break
        } catch (error) {
          /* The page answered with a security check or nothing at all: keep the
             index row rather than show a price the page never published. */
          if (/busy|429/i.test(error instanceof Error ? error.message : '')) outOfReads = true
        }
      }
    }
  }))
  return filled.size === 0 ? rows : rows.map(row => filled.get(row.url) ?? row)
}

/**
 * Runs jobs with a small fixed pool so one supplier never starves the others.
 * `onOutcome` fires the moment a supplier answers, which is what lets the
 * streaming route paint the first cards while the rest are still being read.
 */
async function runPool(
  jobs: Job[],
  deadline: number,
  size = 8,
  onOutcome?: (outcome: Outcome) => void,
): Promise<Outcome[]> {
  const outcomes: Outcome[] = new Array(jobs.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(size, jobs.length) }, async () => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= jobs.length) return
      const outcome = await runPageJob(jobs[index], deadline)
      outcomes[index] = outcome
      if (outcome.rows.length > 0) onOutcome?.(outcome)
    }
  })
  await Promise.all(workers)
  return outcomes.filter(Boolean)
}

export async function runLiveSearch(options: LiveSearchOptions): Promise<LiveSearchPayload> {
  const key = cacheKeyFor(options)
  const ttl = (options.trending ?? !options.q.trim()) ? TTL_TRENDING : TTL_SEARCH

  const cached = options.force ? null : await readCached(key, ttl)
  if (cached) {
    return {
      items: cached.items,
      statuses: cached.statuses,
      pagesRead: cached.pagesRead,
      source: 'server',
      cachedAt: cached.savedAt,
      cachedFrom: 'instance',
    }
  }

  /* A cold instance has an empty cache; the bundled snapshot (`_prewarmData.ts`)
     still answers the common keywords without reading a supplier page. A forced
     read skips it too, which is how the snapshot itself is refreshed. */
  const snapshot = options.force ? null : prewarmed(options)
  if (snapshot) {
    return {
      items: snapshot.items,
      statuses: snapshot.statuses,
      pagesRead: snapshot.pagesRead,
      source: 'server',
      cachedAt: snapshot.savedAt,
      cachedFrom: 'prewarm',
    }
  }

  /* Two identical searches arriving together read the suppliers once. */
  const running = inFlight.get(key)
  if (running) return running

  const job = readSuppliers(options)
    .then(async payload => {
      if (payload.items.length > 0) {
        await writeCached(key, {
          items: payload.items,
          statuses: payload.statuses,
          pagesRead: payload.pagesRead,
          savedAt: Date.now(),
        })
      }
      return payload
    })
    .finally(() => { inFlight.delete(key) })
  inFlight.set(key, job)
  return job
}

const inFlight = new Map<string, Promise<LiveSearchPayload>>()

/** One event of the streaming reply: a supplier's rows as they land, then the final payload. */
export type LiveSearchEvent =
  | { type: 'rows'; supplier: LiveSupplierName; rows: LiveRow[]; collections?: boolean }
  | { type: 'done'; payload: LiveSearchPayload }
  | { type: 'error'; error: string }

/**
 * Same search as `runLiveSearch`, but every supplier that answers is handed back
 * immediately so the page can paint while the slow pages are still being read.
 * A cached keyword answers with no reads at all, which is what makes a repeat
 * search feel instant.
 */
export async function runLiveSearchStream(
  options: LiveSearchOptions,
  emit: (event: LiveSearchEvent) => void,
): Promise<LiveSearchPayload> {
  const key = cacheKeyFor(options)
  const ttl = (options.trending ?? !options.q.trim()) ? TTL_TRENDING : TTL_SEARCH

  const cached = options.force ? null : await readCached(key, ttl)
  if (cached) {
    return {
      items: cached.items,
      statuses: cached.statuses,
      pagesRead: cached.pagesRead,
      source: 'server',
      cachedAt: cached.savedAt,
      cachedFrom: 'instance',
    }
  }

  /* A cold instance has an empty cache; the bundled snapshot (`_prewarmData.ts`)
     still answers the common keywords without reading a supplier page. A forced
     read skips it too, which is how the snapshot itself is refreshed. */
  const snapshot = options.force ? null : prewarmed(options)
  if (snapshot) {
    return {
      items: snapshot.items,
      statuses: snapshot.statuses,
      pagesRead: snapshot.pagesRead,
      source: 'server',
      cachedAt: snapshot.savedAt,
      cachedFrom: 'prewarm',
    }
  }

  const payload = await readSuppliers(options, outcome => {
    emit({
      type: 'rows',
      supplier: outcome.supplier,
      rows: outcome.rows,
      ...(outcome.collections ? { collections: true } : {}),
    })
  })

  if (payload.items.length > 0) {
    await writeCached(key, {
      items: payload.items,
      statuses: payload.statuses,
      pagesRead: payload.pagesRead,
      savedAt: Date.now(),
    })
  }
  return payload
}

/**
 * The last resort for a keyword every supplier route refused: one unrestricted
 * index query, keeping only rows that land on one of the twelve suppliers. It is
 * what keeps a real keyword from coming back empty when the reader drops a burst
 * of page reads.
 */
async function rescueRows(term: string, scoped?: LiveSupplierName, options?: LiveSearchOptions): Promise<LiveRow[]> {
  if (!term.trim()) return []
  const query = `${marketTerm(term, options)} wholesale buy`
  try {
    const text = await readPage(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, false, 20000)
    const rows: LiveRow[] = []
    for (const entry of parseSearchIndex(text)) {
      const supplier = supplierForUrl(entry.url)
      /* A search scoped to one supplier must never answer with another's
         products, which is what an unfiltered rescue used to do. */
      if (!supplier || (scoped && supplier !== scoped)) continue
      const title = indexRowTitle(supplier, entry.title, entry.url)
      if (!title) continue
      rows.push({
        id: urlId(entry.url),
        title,
        image: '',
        price: entry.price,
        url: entry.url,
        supplier,
      })
      if (rows.length >= 24) break
    }
    return rows
  } catch {
    return []
  }
}

async function readSuppliers(
  options: LiveSearchOptions,
  onOutcome?: (outcome: Outcome) => void,
): Promise<LiveSearchPayload> {
  const plan = planFor(options)
  const started = Date.now()
  /* A hard budget for the whole read: whatever answered inside it is returned,
     so the page never waits on the slowest supplier. A keyword search may walk
     the slow reader pages (its route allows a minute); a trending read is a
     quick look and keeps the short budget. */
  const deadline = started + ((options.trending ?? !options.q.trim()) ? 20_000 : 36_000)

  const term = (options.trending ?? !options.q.trim()) ? TRENDING_TERMS[0] : options.q.trim()
  const wants = (name: LiveSupplierName) => (options.supplier ?? 'all') === 'all' || options.supplier === name
  const wanted: LiveSupplierName[] = []
  for (const job of plan) if (wants(job.supplier) && !wanted.includes(job.supplier)) wanted.push(job.supplier)
  for (const name of Object.keys(INDEX_ROUTES) as LiveSupplierName[]) {
    if (wants(name) && !wanted.includes(name)) wanted.push(name)
  }
  /* The index covers only the suppliers whose own keyword page is not being
     read, so no product is listed twice under two ids. It runs beside the page
     reads instead of after them: breadth arrives with the first cards rather
     than a whole page walk later. */
  const pageSuppliers = new Set<LiveSupplierName>(plan.map(job => job.supplier))
  const indexWave = runIndexWave(
    term,
    wanted.filter(name => !pageSuppliers.has(name)),
    [],
    deadline,
    options,
  )

  const outcomes = await runPool(plan, deadline, 8, onOutcome)
  let items = dedupeRows(outcomes.flatMap(outcome => outcome.rows))

  /* One index query covers every supplier that has not answered yet, and it has
     already landed while the pages were still being read. */
  const extra = await indexWave
  if (extra.some(outcome => outcome.rows.length > 0)) {
    items = dedupeRows([...items, ...extra.flatMap(outcome => outcome.rows)])
    extra.filter(outcome => outcome.rows.length > 0).forEach(outcome => onOutcome?.(outcome))
  }

  if (items.length === 0 && options.q.trim()) {
    items = dedupeRows(await rescueRows(
      options.q,
      options.supplier && options.supplier !== 'all' ? options.supplier : undefined,
      options,
    ))
    /* Group the rescue rows per supplier so each one can be painted at once. */
    const bySupplier = new Map<LiveSupplierName, LiveRow[]>()
    for (const row of items) {
      const list = bySupplier.get(row.supplier as LiveSupplierName) ?? []
      list.push(row)
      bySupplier.set(row.supplier as LiveSupplierName, list)
    }
    bySupplier.forEach((rows, supplier) => onOutcome?.({ supplier, rows, error: '' }))
  }
  /* The index knows where each product lives but not what it costs; the product
     pages that still render fill that in before the reply is cached. */
  items = await hydrateIndexRows(
    items,
    Math.min(deadline + 2000, Date.now() + 5000),
    options.supplier && options.supplier !== 'all' ? options.supplier : undefined,
  )

  const suppliers = wanted

  const allOutcomes = [...outcomes, ...extra]
  const pagesRead = allOutcomes.filter(outcome => outcome.rows.length > 0).length
    + (items.length > 0 && allOutcomes.every(outcome => outcome.rows.length === 0) ? 1 : 0)

  const statuses: LiveSearchStatus[] = suppliers.map(supplier => {
    const mine = allOutcomes.filter(outcome => outcome.supplier === supplier)
    /* Pages overlap, so the count is what survived de-duplication. */
    const count = items.filter(item => item.supplier === supplier).length
    const collections = mine.some(outcome => outcome.collections)
    const failure = mine.find(outcome => outcome.error)
    return {
      supplier,
      count,
      ok: count > 0,
      message: count > 0
        ? collections
          ? `${count} live pages — this supplier's product pages block automated reads, so its own keyword page is listed`
          : `${count} live products`
        : failure?.error ?? 'no live match for that keyword',
    }
  })

  return {
    items,
    statuses,
    /* How many reads actually answered, so the dashboard can say what it read. */
    pagesRead,
    source: 'server',
  }
}
