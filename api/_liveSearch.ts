/**
 * The live-search job runner used by `api/live-search.ts`.
 *
 * Why this exists: the public page reader a browser must use allows about twenty
 * reads a minute per visitor IP and drops pages under load, which left every
 * search with 7–10 products. A server reads several pages of the same keyword,
 * retries the reads the reader drops, and adds Made-in-China, whose HTML the
 * browser cannot fetch at all.
 *
 * Nothing here invents a product: every row is parsed from a supplier page, and a
 * supplier that does not answer reports why instead of filling the list.
 */

import { fetchWithTimeout } from './_http'
import { cacheKeyFor, readCached, TTL_SEARCH, TTL_TRENDING, writeCached } from './_liveCache'
import {
  dedupeRows, parseSupplierPage, type LiveRow, type LiveSupplierName,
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

type Target = {
  supplier: LiveSupplierName
  url: string
  /** Read the site's own HTML (server-only); otherwise read through the reader. */
  direct?: boolean
  /** Tried when the first address yields nothing for the keyword. */
  retryUrl?: string
}

type ReaderTerm = { supplier: LiveSupplierName; term: string; pages: number }

/** AliExpress keyword pages a search reads before it stops. */
const ALIEXPRESS_PAGES = 5
/** Made-in-China pages are plain HTML with no reader quota, so read a few. */
const MADE_IN_CHINA_PAGES = 3

const slug = (term: string) => encodeURIComponent(term.trim().toLowerCase().replace(/\s+/g, '-'))
const plus = (term: string) => encodeURIComponent(term.trim())

const aliExpressUrl = (term: string, page: number) =>
  `https://www.aliexpress.us/w/wholesale-${slug(term)}.html?page=${page}`

const banggoodUrl = (term: string) =>
  `https://www.banggood.com/search/${encodeURIComponent(term.trim().toLowerCase().replace(/\s+/g, '-'))}.html`

/** Made-in-China's keyword page: /hot-china-products/Phone_Case.html */
function madeInChinaUrl(term: string): string {
  const words = term.trim().split(/\s+/).filter(Boolean)
  const clean = words.every(word => /^[a-z0-9-]+$/i.test(word))
  if (!clean) return `https://www.made-in-china.com/productdirectory.do?word=${plus(term)}`
  const path = words.map(word => word[0].toUpperCase() + word.slice(1).toLowerCase()).join('_')
  return `https://www.made-in-china.com/products-search/hot-china-products/${path}.html`
}

const TRENDING_TERMS = ['wireless earbuds', 'phone accessories', 'kitchen gadgets']

/** Which keyword shapes are read for a request, and how many pages each. */
function planFor(options: LiveSearchOptions): ReaderTerm[] {
  const keyword = options.q.trim()
  const supplier = options.supplier ?? 'all'
  const trending = options.trending ?? !keyword

  const terms = trending ? TRENDING_TERMS : [keyword]
  const plan: ReaderTerm[] = []
  for (const term of terms) {
    if (supplier === 'all' || supplier === 'AliExpress') {
      /* Trending mixes three keywords on one page each; a search walks pages of
         the one keyword the seller typed. */
      for (let page = 1; page <= (trending ? 1 : ALIEXPRESS_PAGES); page += 1) {
        plan.push({ supplier: 'AliExpress', term, pages: page })
      }
    }
    if ((supplier === 'all' || supplier === 'Alibaba') && !plan.some(item => item.supplier === 'Alibaba')) {
      plan.push({ supplier: 'Alibaba', term, pages: 1 })
    }
    if (supplier === 'all' || supplier === 'Made-in-China') {
      for (let page = 1; page <= (trending ? 1 : MADE_IN_CHINA_PAGES); page += 1) {
        if (!plan.some(item => item.supplier === 'Made-in-China' && item.pages === page)) {
          plan.push({ supplier: 'Made-in-China', term, pages: page })
        }
      }
    }
    /* Banggood answers one page per keyword through the reader. */
    if ((supplier === 'all' || supplier === 'Banggood') && !plan.some(item => item.supplier === 'Banggood')) {
      plan.push({ supplier: 'Banggood', term, pages: 1 })
    }
  }
  return plan
}

function targetFor(job: ReaderTerm): Target {
  if (job.supplier === 'Made-in-China') {
    const first = madeInChinaUrl(job.term)
    const url = job.pages === 1 ? first : first.replace(/\.html$/, `_${job.pages}.html`)
    return {
      supplier: job.supplier,
      url,
      direct: true,
      retryUrl: job.pages === 1
        ? `https://www.made-in-china.com/productdirectory.do?word=${plus(job.term)}`
        : undefined,
    }
  }
  if (job.supplier === 'Alibaba') {
    return {
      supplier: job.supplier,
      url: `https://www.alibaba.com/trade/search?SearchText=${plus(job.term)}`,
    }
  }
  if (job.supplier === 'Banggood') {
    return { supplier: job.supplier, url: banggoodUrl(job.term) }
  }
  return { supplier: job.supplier, url: aliExpressUrl(job.term, job.pages) }
}

/** Reads one address: the site directly when allowed, the reader otherwise. */
async function readTarget(target: Target, url: string): Promise<string> {
  if (target.direct) {
    const response = await fetchWithTimeout(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
    }, 20000)
    if (!response.ok) throw new Error(`the site answered ${response.status}`)
    return await response.text()
  }
  const key = readerKey()
  const response = await fetchWithTimeout(`${READER}${url}`, {
    headers: {
      Accept: 'text/plain',
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
  }, 28000)
  if (!response.ok) throw new Error(`the reader answered ${response.status}`)
  return await response.text()
}

type Outcome = { supplier: LiveSupplierName; rows: LiveRow[]; error: string }

/**
 * Reads one job, retrying a few times: the free reader intermittently answers a
 * short "Maintaining" body instead of the page, and a retry is cheap next to
 * losing a whole page of products. The gap grows so a rate-limited read has time
 * to clear.
 */
async function runJob(job: ReaderTerm, deadline: number): Promise<Outcome> {
  const target = targetFor(job)
  const addresses = [target.url, ...(target.retryUrl ? [target.retryUrl] : [])]
  let lastError = ''
  /* Alibaba answers a captcha far more often than a page, so it gets one try and
     never holds a worker while the reader has quota left for AliExpress. */
  const gaps = job.supplier === 'Alibaba' ? [0] : [0, 1500, 5000]

  for (const address of addresses) {
    for (const gap of gaps) {
      if (Date.now() > deadline) return { supplier: job.supplier, rows: [], error: 'the search ran out of time' }
      if (gap) await new Promise(resolve => setTimeout(resolve, gap))
      try {
        const text = await readTarget(target, address)
        const rows = parseSupplierPage(job.supplier, text)
        if (rows.length >= 3) return { supplier: job.supplier, rows, error: '' }
        lastError = /maintaining|under maintenance/i.test(text.slice(0, 400))
          ? 'the reader was busy — press Refresh results in a moment'
          : rows.length === 0
            ? 'the supplier returned no products for this keyword'
            : 'the supplier returned a partial page'
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'the supplier did not answer'
      }
    }
  }
  return { supplier: job.supplier, rows: [], error: lastError || 'the supplier did not answer' }
}

/** Runs jobs with a small fixed pool so one supplier never starves the others. */
async function runPool(jobs: ReaderTerm[], deadline: number, size = 3): Promise<Outcome[]> {
  const outcomes: Outcome[] = new Array(jobs.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(size, jobs.length) }, async () => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= jobs.length) return
      outcomes[index] = await runJob(jobs[index], deadline)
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

async function readSuppliers(options: LiveSearchOptions): Promise<LiveSearchPayload> {
  const plan = planFor(options)
  const deadline = Date.now() + 48_000
  const outcomes = await runPool(plan, deadline)
  const items = dedupeRows(outcomes.flatMap(outcome => outcome.rows))

  const suppliers: LiveSupplierName[] = []
  for (const job of plan) if (!suppliers.includes(job.supplier)) suppliers.push(job.supplier)

  const pagesRead = outcomes.filter(outcome => outcome.rows.length > 0).length

  const statuses: LiveSearchStatus[] = suppliers.map(supplier => {
    const mine = outcomes.filter(outcome => outcome.supplier === supplier)
    /* Pages overlap, so the count is what survived de-duplication. */
    const count = items.filter(item => item.supplier === supplier).length
    const failure = mine.find(outcome => outcome.error)
    return {
      supplier,
      count,
      ok: count > 0,
      message: count > 0
        ? `${count} live products`
        : failure?.error ?? 'no live match for that keyword',
    }
  })

  return {
    items,
    statuses,
    /* How many pages actually answered, so the dashboard can say what it read. */
    pagesRead,
    source: 'server',
  }
}
