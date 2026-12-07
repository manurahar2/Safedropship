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

import { fetchWithTimeout } from './_http'
import { cacheKeyFor, readCached, TTL_SEARCH, TTL_TRENDING, writeCached } from './_liveCache'
import {
  dedupeRows, INDEX_ROUTES, indexRowTitle, parseSearchIndex, parseSupplierPage, supplierForUrl, tidyIndexTitle,
  type LiveRow, type LiveSupplierName,
} from './_liveParse'

const READER = 'https://r.jina.ai/'
/** Deployments with a reader key get a far higher read allowance; without one the
 *  free tier still answers, just slower and with the occasional dropped page. */
const readerKey = () => process.env.JINA_API_KEY?.trim() ?? ''

export type LiveSearchOptions = {
  q: string
  supplier?: LiveSupplierName | 'all'
  trending?: boolean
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

type IndexJob = {
  kind: 'index'
  supplier: LiveSupplierName
  term: string
}

type Job = PageJob | IndexJob

const INDEX_LIMIT = 12

const slug = (term: string) => encodeURIComponent(term.trim().toLowerCase().replace(/\s+/g, '-'))
const plus = (term: string) => encodeURIComponent(term.trim())

const aliExpressUrl = (term: string, page: number) =>
  `https://www.aliexpress.us/w/wholesale-${slug(term)}.html?page=${page}`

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
  if (wants('AliExpress')) pushPage({ kind: 'page', supplier: 'AliExpress', url: aliExpressUrl(term, 1) })
  if (wants('Alibaba')) pushPage({ kind: 'page', supplier: 'Alibaba', url: `https://www.alibaba.com/trade/search?SearchText=${plus(term)}` })
  if (wants('Banggood')) pushPage({ kind: 'page', supplier: 'Banggood', url: banggoodUrl(term) })
  if (wants('1688')) pushPage({ kind: 'page', supplier: '1688', url: wholesale1688Url(term) })
  if (wants('LightInTheBox')) pushPage({ kind: 'page', supplier: 'LightInTheBox', url: lightInTheBoxUrl(term) })

  /* The suppliers whose own search is a CAPTCHA: read their pages from the index. */
  for (const [name, site] of Object.entries(INDEX_ROUTES) as [LiveSupplierName, NonNullable<(typeof INDEX_ROUTES)[LiveSupplierName]>][]) {
    if (!wants(name)) continue
    jobs.push({ kind: 'index', supplier: name, term: site.host === 'temu.com' && trending ? 'best sellers' : term })
  }

  /* Deeper walks, only once every supplier has had its first page. */
  if (!trending) {
    if (wants('AliExpress')) pushPage({ kind: 'page', supplier: 'AliExpress', url: aliExpressUrl(term, 2) })
    if (wants('Alibaba')) pushPage({ kind: 'page', supplier: 'Alibaba', url: `https://www.alibaba.com/trade/search?SearchText=${plus(term)}&page=2` })
    if (wants('Made-in-China')) {
      const first = madeInChinaUrl(term)
      pushPage({
        kind: 'page',
        supplier: 'Made-in-China',
        url: first,
        direct: true,
        retryUrl: `https://www.made-in-china.com/productdirectory.do?word=${plus(term)}`,
      })
    }
  } else if (wants('Made-in-China')) {
    pushPage({ kind: 'page', supplier: 'Made-in-China', url: madeInChinaUrl(term), direct: true })
  }

  return jobs
}

/** Reads one address: the site directly when allowed, the reader otherwise. */
async function readPage(url: string, direct: boolean | undefined, timeout: number): Promise<string> {
  if (direct) {
    const response = await fetchWithTimeout(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
    }, timeout)
    if (!response.ok) throw new Error(`the site answered ${response.status}`)
    return await response.text()
  }
  const key = readerKey()
  const response = await fetchWithTimeout(`${READER}${url}`, {
    headers: {
      Accept: 'text/plain',
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
  }, timeout)
  if (response.status === 429) throw new Error('the reader is busy — press Refresh results in a minute')
  if (!response.ok) throw new Error(`the reader answered ${response.status}`)
  return await response.text()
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
 * Reads one supplier's pages from the public index: the real product pages it has
 * indexed, or its keyword page when it has no single product indexed. The index is
 * tried twice through different endpoints because it throttles a burst of reads.
 */
async function runIndexJob(job: IndexJob, deadline: number, arranging: string[]): Promise<Outcome> {
  const site = INDEX_ROUTES[job.supplier]
  if (!site) return { supplier: job.supplier, rows: [], error: 'no route for that supplier' }
  const query = `site:${site.host} ${job.term}`
  const endpoints = [
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
    `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`,
  ]
  let lastError = ''

  for (const endpoint of endpoints) {
    if (Date.now() > deadline) break
    try {
      const text = await readPage(endpoint, false, 20000)
      const entries = parseSearchIndex(text)
      const onSite = entries.filter(entry => supplierForUrl(entry.url) === job.supplier)
      const products = onSite.filter(entry => site.product.test(entry.url))

      if (products.length > 0) {
        const rows: LiveRow[] = []
        for (const entry of products) {
          /* A page title that only names the shop is replaced by the words in the
             product address; an id-only address keeps a plain product label. */
          const title = indexRowTitle(job.supplier, entry.title, entry.url)
          if (!title) continue
          rows.push({
            id: urlId(entry.url),
            title,
            image: '',
            price: entry.price,
            url: entry.url,
            supplier: job.supplier,
          })
          if (rows.length >= INDEX_LIMIT) break
        }
        return { supplier: job.supplier, rows, error: '' }
      }

      /* No single product indexed for this keyword: its own keyword page is still
         a real page on the supplier's site and leads to exactly those products. */
      const keywordPages = onSite.filter(entry => site.keyword.test(entry.url))
      if (keywordPages.length > 0) {
        const rows: LiveRow[] = keywordPages.slice(0, 6).map(entry => ({
          id: urlId(entry.url),
          title: tidyIndexTitle(entry.title) || `${job.term} on ${job.supplier}`,
          image: '',
          price: 0,
          url: entry.url,
          supplier: job.supplier,
          collection: true,
        }))
        return { supplier: job.supplier, rows, error: '', collections: true }
      }

      lastError = entries.length === 0
        ? 'the public index did not answer for this keyword'
        : `the public index has no ${job.supplier} page for this keyword`
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'the public index did not answer'
    }
    arranging.push(job.supplier)
  }

  return { supplier: job.supplier, rows: [], error: lastError || 'the public index did not answer' }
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
    for (const gap of [0, 4000]) {
      if (Date.now() > deadline) return { supplier: job.supplier, rows: [], error: 'the search ran out of time' }
      if (gap) await new Promise(resolve => setTimeout(resolve, gap))
      try {
        const text = await readPage(address, job.direct, 26000)
        const rows = parseSupplierPage(job.supplier, text)
        if (rows.length > 0) return { supplier: job.supplier, rows, error: '' }
        lastError = /maintaining|under maintenance/i.test(text.slice(0, 400))
          ? 'the reader was busy — press Refresh results in a moment'
          : 'the supplier returned no products for this keyword'
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'the supplier did not answer'
      }
    }
  }
  return { supplier: job.supplier, rows: [], error: lastError || 'the supplier did not answer' }
}

/** Runs jobs with a small fixed pool so one supplier never starves the others. */
async function runPool(jobs: Job[], deadline: number, size = 4): Promise<Outcome[]> {
  const outcomes: Outcome[] = new Array(jobs.length)
  const arranging: string[] = []
  let cursor = 0
  const workers = Array.from({ length: Math.min(size, jobs.length) }, async () => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= jobs.length) return
      const job = jobs[index]
      outcomes[index] = job.kind === 'index'
        ? await runIndexJob(job, deadline, arranging)
        : await runPageJob(job, deadline)
    }
  })
  await Promise.all(workers)
  return outcomes.filter(Boolean)
}

export async function runLiveSearch(options: LiveSearchOptions): Promise<LiveSearchPayload> {
  const key = cacheKeyFor(options)
  const ttl = (options.trending ?? !options.q.trim()) ? TTL_TRENDING : TTL_SEARCH

  const cached = await readCached(key, ttl)
  if (cached) {
    return {
      items: cached.items,
      statuses: cached.statuses,
      pagesRead: cached.pagesRead,
      source: 'server',
      cachedAt: cached.savedAt,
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

/**
 * The last resort for a keyword every supplier route refused: one unrestricted
 * index query, keeping only rows that land on one of the twelve suppliers. It is
 * what keeps a real keyword from coming back empty when the reader drops a burst
 * of page reads.
 */
async function rescueRows(term: string): Promise<LiveRow[]> {
  if (!term.trim()) return []
  const query = `${term.trim()} wholesale buy`
  try {
    const text = await readPage(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, false, 20000)
    const rows: LiveRow[] = []
    for (const entry of parseSearchIndex(text)) {
      const supplier = supplierForUrl(entry.url)
      if (!supplier) continue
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

async function readSuppliers(options: LiveSearchOptions): Promise<LiveSearchPayload> {
  const plan = planFor(options)
  const deadline = Date.now() + 50_000
  const outcomes = await runPool(plan, deadline)
  let items = dedupeRows(outcomes.flatMap(outcome => outcome.rows))
  if (items.length === 0 && options.q.trim()) {
    items = dedupeRows(await rescueRows(options.q))
  }

  const suppliers: LiveSupplierName[] = []
  for (const job of plan) if (!suppliers.includes(job.supplier)) suppliers.push(job.supplier)

  const pagesRead = outcomes.filter(outcome => outcome.rows.length > 0).length
    + (items.length > 0 && outcomes.every(outcome => outcome.rows.length === 0) ? 1 : 0)

  const statuses: LiveSearchStatus[] = suppliers.map(supplier => {
    const mine = outcomes.filter(outcome => outcome.supplier === supplier)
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
