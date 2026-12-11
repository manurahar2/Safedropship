/**
 * Live supplier search.
 *
 * Every row here comes from the supplier's own search page: the real title, the
 * real price, the real photo and the real product URL a seller opens to buy it.
 * Nothing is generated, and a supplier that cannot be read says so instead of
 * silently inventing products.
 *
 * The deployment's proxy (`api/live-search.ts`) reads first, because it can walk
 * more pages and reach Made-in-China. When the proxy is unavailable this file
 * reads through the public text renderer (https://r.jina.ai) itself, and every
 * reply says which of the two happened. Answers are cached in localStorage so a
 * keyword is only fetched once per TTL.
 */

import { useEffect, useSyncExternalStore } from 'react'
import { apiFetch } from '../data/apiClient'
import { getStored, setStored, KEYS } from './store'
import { estimateShipping, PLATFORM_FEE_RATE } from './pricing'
import type { MarketId, SupplierId, TrendProduct } from './catalog'
import {
  decode, dedupeRows, hydrateRow, hydrationTargets, INDEX_ROUTES, indexRowTitle, isBlocked, money, parseProductDetail,
  parseSearchIndex, parseSupplierPage, supplierForUrl, tidyIndexTitle,
  type LiveRow, type LiveSupplierName,
} from '../../api/_liveParse'
import { rankRows } from './relevance'

export type { LiveSupplierName }

const READER = 'https://r.jina.ai/'
const CACHE_KEY = `${KEYS.settings}.liveSearch`
const TTL_SEARCH = 15 * 60 * 1000
const TTL_TRENDING = 60 * 60 * 1000
/* Bumped whenever the parsers change, so an old snapshot is never replayed. */
const CACHE_VERSION = 18
const PLACEHOLDER = '/products/packaging-open.jpg'
/** AliExpress pages the browser fallback reads; the reader's per-minute cap makes
 *  more than a few pointless. The proxy reads its own pages. */
const BROWSER_PAGES = 2
/** Suppliers whose product page this reader can render, in the order to try them, and
 *  how many pages one search may read so the fallback stays inside the reader's cap.
 *  DHgate and CJ answer with a security check, so they are only tried when the
 *  search is scoped to them. */
const HYDRATE_READABLE: LiveSupplierName[] = ['Spocket', 'Zendrop']
const HYDRATE_ORDER: LiveSupplierName[] = [...HYDRATE_READABLE, 'DHgate', 'CJ Dropshipping']
const HYDRATE_LIMIT = 3

/**
 * Every supplier the search reads, each through the route that answers for it:
 * its own keyword page where that page renders, and the public index where the
 * site answers an automated read with a CAPTCHA. Made-in-China is read by the
 * server proxy only, because its site sends no CORS header.
 */
export const LIVE_SUPPLIERS = [
  'AliExpress', 'Alibaba', '1688', 'Made-in-China', 'Banggood', 'LightInTheBox',
  'DHgate', 'CJ Dropshipping', 'Temu', 'Global Sources', 'Spocket', 'Zendrop',
] as const


/**
 * Supplier photos are hotlink-protected on some networks, so every remote image
 * goes through a free, keyless image proxy that returns a plain JPEG.
 */
export function proxiedImage(url: string): string {
  if (!url) return PLACEHOLDER
  if (!/alicdn|aliexpress-media|alibaba|1688|staticbg|banggood|rightinthebox|lightinthebox|zendrop|spocket/.test(url)) return url
  const bare = url.replace(/^https?:\/\//, '').split('?')[0]
  if (!bare) return PLACEHOLDER
  return `https://images.weserv.nl/?url=${bare}&w=600&output=jpg&q=80`
}

/** Browsing keywords that stand in for “top trending” on the home feed. */
const TRENDING_TERMS = ['wireless earbuds', 'phone accessories', 'kitchen gadgets']

export type LiveStatus = {
  supplier: SupplierId
  count: number
  ok: boolean
  message: string
}

export type LiveSource = 'server' | 'browser'

export type LiveResult = {
  items: TrendProduct[]
  statuses: LiveStatus[]
  fetchedAt: number
  /** Where the rows were read: the deployment's proxy, or this browser. */
  source: LiveSource
  /** Supplier pages that were read, so the page can say what it covered. */
  pagesRead: number
  /** Served from a cached read instead of a fresh one. */
  cached?: boolean
  /** Why the server proxy was not used, when the browser did the reading. */
  proxyNote?: string
  /** Set when the result is one pasted product page rather than a keyword search. */
  urlRead?: string
  /** The ship-to market this search was scoped to, when one was picked. */
  market?: MarketId | 'all'
  /** Ship-to market label for display, e.g. 'USA', 'UK'. */
  marketLabel?: string
}

type Row = LiveRow

type CacheEntry = { at: number; items: TrendProduct[]; source?: LiveSource; pages?: number }
type CacheMap = Record<string, CacheEntry>

const cache = (): CacheMap => getStored<CacheMap>(CACHE_KEY, {})

function saveCache(key: string, items: TrendProduct[], source: LiveSource, pages: number) {
  const map = cache()
  map[key] = { at: Date.now(), items, source, pages }
  /* Keep the newest 24 keywords so the map cannot grow without bound. */
  const trimmed = Object.fromEntries(
    Object.entries(map).sort((a, b) => b[1].at - a[1].at).slice(0, 24),
  )
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed))
}

/**
 * One name for a keyword: the saved answer, the prefetch and the live read all
 * look a search up under this key, so none of them can miss the others' work.
 */
const searchKey = (term: string, supplier: SupplierId | 'all', trending = false, market = 'all') =>
  `live${CACHE_VERSION}:${supplier}:${market}:${trending ? 'trending' : term.trim().toLowerCase()}`

/**
 * A saved answer for a keyword, even when it is older than the TTL. The page
 * paints it on the first frame of a search and refreshes underneath, which is
 * what makes a repeat search appear instantly instead of blanking the grid.
 */
export function cachedSearch(term: string, options: SearchOptions = {}): LiveResult | null {
  const keyword = term.trim()
  const trending = options.trending ?? !keyword
  const supplier = options.supplier ?? 'all'
  const entry = cache()[searchKey(keyword, supplier, trending, options.market ?? 'all')]
  if (!entry || entry.items.length === 0) return null
  return resultFromEntry(entry, supplier, options.market ?? 'all')
}

/** Turns one saved snapshot into the same result shape a live read returns. */
function resultFromEntry(entry: CacheEntry, supplier: SupplierId | 'all', market: MarketId | 'all' = 'all'): LiveResult {
  return {
    items: entry.items,
    fetchedAt: entry.at,
    source: entry.source ?? 'browser',
    pagesRead: entry.pages ?? 0,
    cached: true,
    market,
    statuses: LIVE_SUPPLIERS.filter(id => supplier === 'all' || id === supplier).map(id => {
      const count = entry.items.filter(item => item.supplier === id).length
      return {
        supplier: id,
        count,
        ok: count > 0,
        message: count > 0 ? 'cached live products' : 'not read in that search',
      }
    }),
  }
}

/** Debounce-friendly cache read: a hit means no network request at all. */
function cached(key: string, ttl: number): CacheEntry | null {
  const entry = cache()[key]
  if (!entry) return null
  return Date.now() - entry.at < ttl ? entry : null
}

async function readPage(target: string, signal?: AbortSignal): Promise<string> {
  const controller = new AbortController()
  /* A tight budget per page: a reader that has not answered in a few seconds is
     not going to answer in twenty, and the grid must not wait for it. */
  const timer = window.setTimeout(() => controller.abort(), 9000)
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort)
  try {
    const response = await fetch(`${READER}${target}`, {
      headers: { Accept: 'text/plain' },
      signal: controller.signal,
    })
    if (response.status === 429) throw new Error('the reader is busy — press Refresh results in a minute')
    if (!response.ok) throw new Error(`the reader answered ${response.status}`)
    return await response.text()
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

/* -------------------------------------------------------------- mapping */

const hash = (value: string) => {
  let result = 0
  for (let index = 0; index < value.length; index += 1) result = (result * 31 + value.charCodeAt(index)) >>> 0
  return result
}

const SUPPLIER_CODE: Partial<Record<SupplierId, string>> = {
  AliExpress: 'ae', Alibaba: 'alb', '1688': '1688', 'Made-in-China': 'mic', Banggood: 'bg',
  LightInTheBox: 'litb', DHgate: 'dhg', 'CJ Dropshipping': 'cj', Temu: 'temu',
  'Global Sources': 'gs', Spocket: 'spk', Zendrop: 'zdr',
}
const supplierCode = (supplier: SupplierId) => SUPPLIER_CODE[supplier] ?? 'ae'
const supplierSku = (row: Row) => `${supplierCode(row.supplier).toUpperCase()}-${row.id.slice(-8)}`
/** A wholesale minimum worth showing and filtering on; 1 unit is the norm. */
const moqAtLeastTwo = (moq?: string) => {
  const units = Number((moq ?? '').replace(/\D/g, ''))
  return units > 1 ? units : undefined
}

/**
 * A suggested resale price for a live listing: at least 2.5x cost, and never so
 * low that shipping and marketplace fees eat a ~$3 net profit. The seller's own
 * pricing rule replaces it wherever the rule is switched on.
 */
function suggestedRetail(cost: number): number {
  const floor = (cost + estimateShipping(cost) + 3) / (1 - PLATFORM_FEE_RATE)
  return Math.round(Math.max(cost * 2.5, floor) * 100) / 100
}

/** A live row in the shape the cards, filters and pricing engine already read. */
export function toTrendProduct(row: Row, market: MarketId | 'all' = 'all'): TrendProduct {
  const image = proxiedImage(row.image)
  /* Some suppliers (CJ, DHgate, Zendrop) publish a product page without a price.
     A cost of zero is kept as zero so the card can say “price on supplier page”
     instead of inventing a retail price and a margin from nothing. */
  const cost = Number(row.price) > 0 ? Number(row.price) : 0
  const retail = cost > 0 ? suggestedRetail(cost) : 0
  return {
    id: `live-${supplierCode(row.supplier)}-${row.id}`,
    index: hash(row.id) % 97,
    title: row.title,
    image,
    gallery: [image],
    market: market === 'all' ? 'USA' : market,
    marketBadge: row.collection ? 'Supplier page' : row.sold ?? 'Live',
    collections: ['in-demand'],
    supplier: row.supplier,
    supplierSku: supplierSku(row),
    connector: 'live',
    cost,
    retail,
    marginPct: cost > 0 ? Math.round((retail / cost - 1) * 100) / 100 : 0,
    deliveryDays: [9, 14],
    weightGrams: 0,
    rating: row.rating ?? 0,
    orders: row.soldCount ?? 0,
    specs: [
      { label: 'Ships from', value: 'China supplier warehouse' },
      { label: 'Source', value: row.collection ? `${row.supplier} keyword page` : `${row.supplier} live listing` },
      { label: 'Minimum order', value: row.moq ?? '1 unit' },
      { label: 'Warranty', value: 'Supplier policy applies' },
      { label: 'Snapshot', value: row.wasPrice ? `Was $${row.wasPrice.toFixed(2)}` : 'Live price' },
    ],
    url: row.url,
    moqUnits: moqAtLeastTwo(row.moq),
    warehouses: ['China'],
  }
}

/* ------------------------------------------------------------- relevance */

/**
 * A keyword search keeps only the rows that belong to the keyword. A supplier
 * keyword page also lists sponsored rows and “you may also like” rows, and those
 * are what used to fill the grid with socks and cups beside a jeans search.
 * Browsing (no keyword) is left exactly as the suppliers returned it.
 */
const relevantRows = (rows: Row[], keyword: string) => (keyword.trim() ? rankRows(rows, keyword) : rows)

/**
 * A supplier chip counts what the grid can actually show, so a chip never
 * promises rows that the relevance filter dropped.
 */
function alignStatuses(statuses: LiveStatus[], items: TrendProduct[]): LiveStatus[] {
  return statuses.map(status => {
    const count = items.filter(item => item.supplier === status.supplier).length
    return count > 0
      ? { ...status, count }
      : { ...status, count: 0, ok: false, message: 'no live match for that keyword' }
  })
}

/* ---------------------------------------------------------------- search */

const slug = (term: string) => encodeURIComponent(term.trim().toLowerCase().replace(/\s+/g, '-'))

const targetFor = (supplier: SupplierId, term: string, page = 1, market: MarketId | 'all' = 'all') => {
  if (supplier === 'Alibaba') return `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(term)}`
  if (supplier === 'Banggood') return `https://www.banggood.com/search/${encodeURIComponent(term.trim().toLowerCase().replace(/\s+/g, '-'))}.html`
  if (supplier === '1688') return `https://www.1688.com/en/product-search/${slug(term)}.html`
  if (supplier === 'LightInTheBox') return `https://www.lightinthebox.com/search?q=${encodeURIComponent(term)}`
  const host = market === 'UK' ? 'aliexpress.co.uk' : market === 'Canada' ? 'aliexpress.ca' : market === 'Australia' ? 'aliexpress.com.au' : market === 'Europe' ? 'aliexpress.eu' : 'aliexpress.us'
  return `https://www.${host}/w/wholesale-${slug(term)}.html?page=${page}`
}

/**
 * Reads a site's pages from the public index when its own search answers with a
 * CAPTCHA. The product pages come back when the index has them; otherwise the
 * supplier's own keyword page is returned, marked as a collection.
 */
async function readIndexPages(
  supplier: LiveSupplierName,
  term: string,
  signal?: AbortSignal,
  market: MarketId | 'all' = 'all',
): Promise<{ rows: Row[]; collections: boolean; error: string }> {
  const site = INDEX_ROUTES[supplier]
    ?? (supplier === 'Made-in-China'
      ? { host: 'made-in-china.com', product: /made-in-china\.com\/product\//i, keyword: /made-in-china\.com\//i }
      : null)
  if (!site) return { rows: [], collections: false, error: 'no route for that supplier' }

  const scopedTerm = market !== 'all' && term.trim() ? `${term} ${market}` : term
  const query = `site:${site.host} ${scopedTerm}`
  let lastError = ''
  for (const endpoint of [
    `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
    `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`,
  ]) {
    try {
      const text = await readPage(endpoint, signal)
      const entries = parseSearchIndex(text).filter(entry => supplierForUrl(entry.url) === supplier)
      const products = entries.filter(entry => site.product.test(entry.url))
      if (products.length > 0) {
        const rows: Row[] = []
        for (const entry of products) {
          const title = indexRowTitle(supplier, entry.title, entry.url)
          if (!title) continue
          rows.push({
            id: `idx-${hash(entry.url).toString(36)}`,
            title,
            image: '',
            price: entry.price,
            url: entry.url,
            supplier,
          })
          if (rows.length >= 12) break
        }
        return { rows, collections: false, error: '' }
      }
      const pages = entries.filter(entry => site.keyword.test(entry.url))
      if (pages.length > 0) {
        return {
          rows: pages.slice(0, 6).map(entry => ({
            id: `idx-${hash(entry.url).toString(36)}`,
            title: tidyIndexTitle(entry.title) || `${term} on ${supplier}`,
            image: '',
            price: 0,
            url: entry.url,
            supplier,
            collection: true,
          })),
          collections: true,
          error: '',
        }
      }
      lastError = entries.length === 0
        ? 'the public index did not answer for this keyword'
        : `the public index has no ${supplier} page for this keyword`
    } catch (error) {
      if (signal?.aborted) throw error
      lastError = error instanceof Error ? error.message : 'the public index did not answer'
    }
  }
  return { rows: [], collections: false, error: lastError || 'the public index did not answer' }
}

/**
 * Reads the product pages behind the rows the index returned, so a card shows the
 * page's own price and photo instead of the placeholder. A page that answers with a
 * security check leaves its row exactly as the index returned it.
 */
async function hydrateIndexRows(rows: Row[], signal?: AbortSignal, scoped?: LiveSupplierName): Promise<Row[]> {
  const targets = hydrationTargets(rows, scoped ? HYDRATE_ORDER : HYDRATE_READABLE, HYDRATE_LIMIT)
  if (targets.length === 0) return rows

  const filled = new Map<string, Row>()
  /* Once the reader is out of allowance every further read fails, so stop. */
  let outOfReads = false
  let cursor = 0
  await Promise.all(Array.from({ length: Math.min(2, targets.length) }, async () => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= targets.length || outOfReads || signal?.aborted) return
      const row = targets[index]
      try {
        const text = await readPage(row.url, signal)
        const detail = parseProductDetail(row.supplier, text)
        if (detail) filled.set(row.url, hydrateRow(row, detail))
      } catch (error) {
        if (signal?.aborted) throw error
        if (/busy|429/i.test(error instanceof Error ? error.message : '')) outOfReads = true
        /* Keep the index row: the page did not answer, so nothing is invented. */
      }
    }
  }))
  return filled.size === 0 ? rows : rows.map(row => filled.get(row.url) ?? row)
}

type SearchOptions = {
  supplier?: SupplierId | 'all'
  signal?: AbortSignal
  /** Ship-to market (USA/UK/Canada/Australia/Europe); `all` = worldwide. */
  market?: MarketId | 'all'
  /** Browsing (no keyword): merge a few trending keywords, cache for an hour. */
  trending?: boolean
  /** Ignore the saved snapshot and read the storefronts again. */
  force?: boolean
  /**
   * Called with each supplier's rows the moment they land, so the page paints
   * products while the slow suppliers are still being read. When set, the proxy
   * is asked for its streaming reply; without it the call waits for one payload.
   */
  onPartial?: (items: TrendProduct[], supplier: SupplierId | 'all') => void
  /**
   * Ask only the deployment's proxy. The typing prefetch uses it so a keyword
   * nobody has searched yet never spends this browser's reader allowance.
   */
  proxyOnly?: boolean
}


type ProxyPayload = {
  ok?: boolean
  error?: string
  items?: (Omit<Row, 'supplier'> & { supplier: SupplierId })[]
  statuses?: { supplier: SupplierId; count: number; ok: boolean; message: string }[]
  pagesRead?: number
  /** Set when the proxy answered from its own shared cache. */
  cachedAt?: number
}

/**
 * Asks the deployment's own proxy for the keyword. It reads several AliExpress
 * pages, retries the pages the public reader drops, and adds Made-in-China,
 * which no browser can fetch. A failure here is not an error for the seller: the
 * browser path below still answers, and says it is the capped one.
 */
async function readThroughProxy(
  keyword: string,
  supplier: SupplierId | 'all',
  trending: boolean,
  signal?: AbortSignal,
  force = false,
  market: MarketId | 'all' = 'all',
): Promise<{ result: LiveResult | null; note: string }> {
  try {
    const response = await apiFetch('/api/live-search', {
      method: 'POST',
      body: JSON.stringify({ q: keyword, supplier, trending, market, ...(force ? { force: true } : {}) }),
      signal,
    })
    const payload = (await response.json().catch(() => null)) as ProxyPayload | null
    if (!response.ok || !payload || payload.ok === false) {
      const reason = payload?.error
        ?? (response.status === 401 ? 'sign in to use the server proxy' : `no reply from /api/live-search (${response.status})`)
      return { result: null, note: reason }
    }
    const rows = relevantRows((payload.items ?? []) as Row[], keyword)
    const items = rows.map(row => toTrendProduct(row, market))
    if (items.length === 0) {
      return {
        result: null,
        note: (payload.items?.length ?? 0) > 0
          ? `the suppliers returned ${payload.items?.length} rows but none for “${keyword}”`
          : payload.statuses?.find(status => status.message)?.message ?? 'the supplier pages returned no products',
      }
    }
    const cachedAt = typeof payload.cachedAt === 'number' ? payload.cachedAt : 0
    return {
      result: {
        items,
        statuses: alignStatuses(payload.statuses ?? [], items),
        fetchedAt: cachedAt || Date.now(),
        source: 'server',
        pagesRead: payload.pagesRead ?? 0,
        ...(cachedAt ? { cached: true } : {}),
        market,
      },
      note: '',
    }
  } catch (error) {
    if (signal?.aborted) throw error
    return { result: null, note: error instanceof Error ? error.message : 'the search proxy did not answer' }
  }
}

/** One line of the streaming reply: a supplier's rows, then the final payload. */
type ServerEvent =
  | { type: 'rows'; supplier?: SupplierId; rows?: Row[] }
  | { type: 'done'; ok?: boolean; items?: Row[]; statuses?: LiveStatus[]; pagesRead?: number; cachedAt?: number }
  | { type: 'error'; error?: string }

/**
 * Streams the proxy's reply: each supplier's rows are handed to `onPartial` as
 * soon as its page lands, and the final payload arrives on the `done` line. A
 * cache hit comes back in the same shape in one line, so a repeat search never
 * shows an empty grid.
 */
async function readThroughProxyStream(
  keyword: string,
  supplier: SupplierId | 'all',
  trending: boolean,
  onPartial: (items: TrendProduct[], supplier: SupplierId | 'all') => void,
  signal?: AbortSignal,
  force = false,
  market: MarketId | 'all' = 'all',
): Promise<{ result: LiveResult | null; note: string }> {
  let note = ''
  try {
    const response = await apiFetch('/api/live-search', {
      method: 'POST',
      body: JSON.stringify({ q: keyword, supplier, trending, market, stream: true, ...(force ? { force: true } : {}) }),
      signal,
    })
    if (!response.ok || !response.body) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null
      return {
        result: null,
        note: payload?.error
          ?? (response.status === 401 ? 'sign in to use the server proxy' : `no reply from /api/live-search (${response.status})`),
      }
    }

    const contentType = response.headers.get('content-type') ?? ''
    /* An older deployment answers the stream request with one plain payload. */
    if (!contentType.includes('ndjson')) {
      const payload = (await response.json().catch(() => null)) as ProxyPayload | null
      if (!payload || payload.ok === false || !payload.items?.length) {
        return { result: null, note: payload?.error ?? 'the supplier pages returned no products' }
      }
                const items = relevantRows(payload.items as Row[], keyword).map(row => toTrendProduct(row, market))
      if (items.length === 0) {
        return { result: null, note: keyword ? `no “${keyword}” listing in that reply` : 'the supplier pages returned no products' }
      }
      onPartial(items, supplier)
      return {
        result: {
          items,
          statuses: alignStatuses(payload.statuses ?? [], items),
          fetchedAt: payload.cachedAt || Date.now(),
          source: 'server',
          pagesRead: payload.pagesRead ?? 0,
          ...(payload.cachedAt ? { cached: true } : {}),
        },
        note: '',
      }
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let final: LiveResult | null = null
    const seen = new Set<string>()

    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed) continue
        let event: ServerEvent
        try {
          event = JSON.parse(trimmed) as ServerEvent
        } catch {
          continue
        }
        if (event.type === 'rows' && event.rows?.length) {
          const fresh: TrendProduct[] = []
          for (const row of relevantRows(event.rows, keyword)) {
            const product = toTrendProduct(row, market)
            if (seen.has(product.id)) continue
            seen.add(product.id)
            fresh.push(product)
          }
          if (fresh.length > 0) onPartial(fresh, event.supplier ?? supplier)
        } else if (event.type === 'done' && event.items) {
          const items = relevantRows(event.items, keyword).map(row => toTrendProduct(row, market))
          final = {
            items,
            statuses: alignStatuses(event.statuses ?? [], items),
            fetchedAt: event.cachedAt || Date.now(),
            source: 'server',
            pagesRead: event.pagesRead ?? 0,
            ...(event.cachedAt ? { cached: true } : {}),
          }
        } else if (event.type === 'error') {
          note = event.error ?? 'the supplier pages did not answer'
        }
      }
    }

    return { result: final, note: note || (final ? '' : 'the search stream ended without a result') }
  } catch (error) {
    if (signal?.aborted) throw error
    return { result: null, note: error instanceof Error ? error.message : 'the search proxy did not answer' }
  }
}

/** Server proxy na ho to browser me chalane wala country-targeted search. */
export async function searchLive(term: string, options: SearchOptions = {}): Promise<LiveResult> {
  const keyword = term.trim()
  const trending = options.trending ?? !keyword
  const supplier = options.supplier ?? 'all'
  const market = options.market ?? 'all'
  const cacheKey = searchKey(keyword, supplier, trending, market)
  const ttl = trending ? TTL_TRENDING : TTL_SEARCH

  const entry = options.force ? null : cached(cacheKey, ttl)
  if (entry) {
    saveIndex(entry.items)
    return resultFromEntry(entry, supplier, market)
  }

  const proxy = options.onPartial
    ? await readThroughProxyStream(keyword, supplier, trending, options.onPartial, options.signal, options.force === true, market)
    : await readThroughProxy(keyword, supplier, trending, options.signal, options.force === true, market)
  if (proxy.result) {
    saveCache(cacheKey, proxy.result.items, 'server', proxy.result.pagesRead)
    saveIndex(proxy.result.items)
    return proxy.result
  }

  /* A prefetch gives up quietly: the seller has not run this search yet. */
  if (options.proxyOnly) {
    return { items: [], statuses: [], fetchedAt: Date.now(), source: 'browser', pagesRead: 0, proxyNote: proxy.note }
  }

  /*
   * Browser fallback: the proxy is unavailable, so this browser reads the keyword
   * itself. Sites that publish their results as plain pages are read directly;
   * sites that answer with a CAPTCHA are asked about through the public index, and
   * Made-in-China is read the same way because its own HTML sends no CORS header.
   */
  const wanted = LIVE_SUPPLIERS.filter(id => supplier === 'all' || id === supplier)
  const searchTerm = trending ? TRENDING_TERMS[0] : keyword
  const pages = trending ? 1 : BROWSER_PAGES

  type Reading = { supplier: LiveSupplierName; rows: Row[]; collections?: boolean; error: string }
  const readings: Reading[] = []

  /* Every page that lands is painted at once, so the first cards appear a second
     or two after the click instead of after the slowest supplier answers. */
  const emitted = new Set<string>()
  const emitFresh = () => {
    if (!options.onPartial) return
    const fresh = relevantRows(dedupeRows(readings.flatMap(reading => reading.rows)), keyword)
      .map(row => toTrendProduct(row, market))
      .filter(item => !emitted.has(item.id))
    if (fresh.length === 0) return
    fresh.forEach(item => emitted.add(item.id))
    options.onPartial(fresh, supplier)
  }

  const pageTasks: (() => Promise<void>)[] = []
  /* The first page of every supplier is read before any second page, so breadth
     arrives in the first seconds instead of after one supplier's deep walk. */
  for (let page = 1; page <= pages; page += 1) {
    for (const id of wanted) {
      /* Amazon and Made-in-China answer only a server read (CORS), so the
         browser fallback leaves them to the proxy instead of reading a wrong page. */
      if (INDEX_ROUTES[id] || id === 'Made-in-China') continue
      pageTasks.push(async () => {
        try {
          /* The page the typing prefetch read — or is still reading — is taken
             from there: a guest's click then neither waits on a cold read of it
             nor spends a second read on the same page. */
          if (id === 'AliExpress' && page === 1) {
            const warm = await takeWarmRead(cacheKey)
            if (warm.length > 0) {
              readings.push({ supplier: id, rows: warm, error: '' })
              return
            }
          }
          const text = await readPage(targetFor(id, searchTerm, page, market), options.signal)
          readings.push({ supplier: id, rows: parseSupplierPage(id, text), error: '' })
        } catch (error) {
          if (options.signal?.aborted) throw error
          readings.push({ supplier: id, rows: [], error: error instanceof Error ? error.message : 'the supplier did not answer' })
        }
      })
    }
  }

  const indexTasks = wanted
    .filter(id => INDEX_ROUTES[id] || id === 'Made-in-China')
    .map(id => async () => {
      try {
        const result = await readIndexPages(id, searchTerm, options.signal, market)
        readings.push({ supplier: id, ...result })
      } catch (error) {
        if (options.signal?.aborted) throw error
        readings.push({ supplier: id, rows: [], error: error instanceof Error ? error.message : 'the public index did not answer' })
      }
    })

  /* A small pool, with a short gap: the reader drops a burst of parallel reads. */
  const tasks = [...pageTasks, ...indexTasks]
  let cursor = 0
  await Promise.all(Array.from({ length: Math.min(4, tasks.length) }, async () => {
    for (;;) {
      const index = cursor
      cursor += 1
      if (index >= tasks.length) return
      if (options.signal?.aborted) return
      if (index > 0) await new Promise(resolve => window.setTimeout(resolve, 120))
      await tasks[index]()
      emitFresh()
    }
  }))

  let rows = dedupeRows(readings.flatMap(reading => reading.rows))

  /* Nothing answered: one unrestricted index query, keeping rows that land on a
     supplier, so a real keyword is never shown as an empty page. */
  if (rows.length === 0 && keyword.trim()) {
    try {
      const text = await readPage(
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(`${keyword.trim()}${market !== 'all' ? ` ${market}` : ''} wholesale buy`)}`,
        options.signal,
      )
      rows = dedupeRows(parseSearchIndex(text).flatMap(entry => {
        const supplier = supplierForUrl(entry.url)
        if (!supplier) return []
        const comparable = indexRowTitle(supplier, entry.title, entry.url)
        if (!comparable) return []
        return [{
          id: `idx-${hash(entry.url).toString(36)}`,
          title: comparable,
          image: '',
          price: entry.price,
          url: entry.url,
          supplier,
        } as Row]
      }).slice(0, 24))
      rows = relevantRows(rows, keyword)
    } catch {
      /* Keep the empty result rather than hiding why nothing was read. */
    }
  }

  /* The index knows where each listing lives but not what it costs, so the product
     pages that still render fill in their own price and photo. */
  const scoped = supplier !== 'all' && (HYDRATE_ORDER as string[]).includes(supplier)
    ? supplier as LiveSupplierName
    : undefined
  rows = relevantRows(await hydrateIndexRows(rows, options.signal, scoped), keyword)

  const items = rows.map(row => toTrendProduct(row, market))
  const pagesRead = readings.filter(reading => reading.rows.length > 0).length
  if (items.length > 0) saveCache(cacheKey, items, 'browser', pagesRead)
  saveIndex(items)

  const statuses: LiveStatus[] = wanted.map(id => {
    const mine = readings.filter(reading => reading.supplier === id)
    /* Count what survived de-duplication, so the chip agrees with the result
       total instead of adding up overlapping pages. */
    const count = items.filter(item => item.supplier === id).length
    const collections = mine.some(reading => reading.collections)
    const failed = mine.find(reading => reading.error)
    return {
      supplier: id,
      count,
      ok: count > 0,
      message: count > 0
        ? collections
          ? `${count} live pages — its product pages block automated reads, so its own keyword page is listed`
          : `${count} live products`
        : failed?.error ?? 'no live match for that keyword',
    }
  })

  return { items, statuses, fetchedAt: Date.now(), source: 'browser', pagesRead, proxyNote: proxy.note, market }
}

/* -------------------------------------------------------------- warm reads */

/**
 * One supplier page read while the seller is still typing, for a guest whose
 * search has no server proxy behind it. AliExpress' first page is the source a
 * browser search reads first anyway, so the read is never wasted: the search that
 * follows reuses these rows instead of fetching the page a second time.
 */
const WARM_TTL = 2 * 60 * 1000
/** The public reader caps reads per minute, so a warm-up never bursts. */
const WARM_GAP = 4000
const WARM_KEEP = 6

const warmReads = new Map<string, { at: number; rows: Row[] }>()
const warmPending = new Map<string, Promise<Row[]>>()
let warmStartedAt = 0

/** Reads that one page, hands its cards to the prefetch listeners, and keeps it. */
async function warmGuestRead(
  key: string,
  keyword: string,
  emit: (items: TrendProduct[]) => void,
  market: MarketId | 'all' = 'all',
): Promise<Row[]> {
  const running = warmPending.get(key)
  if (running) return running
  if (Date.now() - warmStartedAt < WARM_GAP) return []
  warmStartedAt = Date.now()

  const task = readPage(targetFor('AliExpress', keyword, 1, market))
    .then(text => {
      const rows = parseSupplierPage('AliExpress', text)
      if (rows.length > 0) {
        warmReads.set(key, { at: Date.now(), rows })
        /* Keep only the newest keywords: a warm read is a hint, not a store. */
        for (const old of [...warmReads.keys()].slice(0, Math.max(0, warmReads.size - WARM_KEEP))) warmReads.delete(old)
        emit(relevantRows(rows, keyword).map(row => toTrendProduct(row, market)))
      }
      return rows
    })
    .catch(() => [] as Row[])
    .finally(() => { warmPending.delete(key) })
  warmPending.set(key, task)
  return task
}

/** Takes the prefetched page for a keyword, waiting for it when it is in flight. */
async function takeWarmRead(key: string): Promise<Row[]> {
  const saved = warmReads.get(key)
  warmReads.delete(key)
  if (saved && Date.now() - saved.at < WARM_TTL) return saved.rows
  return warmPending.get(key) ?? []
}

/* ---------------------------------------------------------------- prefetch */

/**
 * A search the page starts while the seller is still typing, so the click that
 * follows lands on rows that are already arriving instead of a blank grid. Only
 * the server proxy is asked, and only one prefetch runs at a time: the newest
 * keyword replaces the previous one.
 */
type PrefetchJob = {
  partials: TrendProduct[][]
  listeners: Set<(items: TrendProduct[]) => void>
  result: Promise<LiveResult | null>
}

export type PrefetchHandle = {
  /** Rows the prefetch has already received, oldest first. */
  partials: TrendProduct[][]
  /** Rows that arrive from now on. Returns an unsubscribe. */
  listen: (listener: (items: TrendProduct[]) => void) => () => void
  result: Promise<LiveResult | null>
}

const prefetches = new Map<string, PrefetchJob>()
let prefetchAbort: AbortController | null = null

/** Starts reading a keyword in the background; a no-op when it is already saved. */
export function prefetchSearch(term: string, supplier: SupplierId | 'all' = 'all', market: MarketId | 'all' = 'all'): void {
  const keyword = term.trim()
  if (keyword.length < 3) return
  const key = searchKey(keyword, supplier, false, market)
  if (prefetches.has(key) || cached(key, TTL_SEARCH)) return

  prefetchAbort?.abort()
  const controller = new AbortController()
  prefetchAbort = controller

  const job: PrefetchJob = { partials: [], listeners: new Set(), result: Promise.resolve(null) }
  const share = (items: TrendProduct[]) => {
    job.partials.push(items)
    job.listeners.forEach(listener => listener(items))
  }
  prefetches.set(key, job)
  job.result = searchLive(keyword, {
    supplier,
    market,
    proxyOnly: true,
    signal: controller.signal,
    onPartial: share,
  })
    .catch(() => null)
    /* No signed-in proxy, so nothing was read yet: fetch the one page a guest
       search reads first, now, while the seller is still typing. */
    .then(result => {
      if (!result || result.items.length > 0 || controller.signal.aborted) return result
      if (supplier !== 'all' && supplier !== 'AliExpress') return result
      /* Warm in the background: the click picks this page up inside its own read,
         so nothing here is blocked and the page is never fetched twice. */
      void warmGuestRead(key, keyword, share, market)
      return result
    })
    .finally(() => {
      job.listeners.clear()
      prefetches.delete(key)
    })
}

/**
 * Hands the running prefetch for a keyword to the page, so pressing Search
 * follows the read that is already in flight instead of asking the suppliers a
 * second time. Replaying its rows makes the click paint immediately.
 */
export function claimPrefetch(term: string, supplier: SupplierId | 'all' = 'all', market: MarketId | 'all' = 'all'): PrefetchHandle | null {
  const job = prefetches.get(searchKey(term, supplier, false, market))
  if (!job) return null
  return {
    partials: job.partials.slice(),
    listen: listener => {
      job.listeners.add(listener)
      return () => { job.listeners.delete(listener) }
    },
    result: job.result,
  }
}

/* ---------------------------------------------------------- URL importing */

export type ImportedSource = {
  title: string
  image: string
  price: number
  supplier: SupplierId
  url: string
}

const supplierForHost = (host: string): SupplierId | null => {
  if (/aliexpress/.test(host)) return 'AliExpress'
  if (/alibaba/.test(host)) return 'Alibaba'
  if (/made-in-china/.test(host)) return 'Made-in-China'
  if (/banggood/.test(host)) return 'Banggood'
  if (/1688/.test(host)) return '1688'
  if (/dhgate/.test(host)) return 'DHgate'
  if (/temu/.test(host)) return 'Temu'
  if (/lightinthebox/.test(host)) return 'LightInTheBox'
  if (/globalsources/.test(host)) return 'Global Sources'
  if (/cjdropshipping|cjdrop/.test(host)) return 'CJ Dropshipping'
  if (/spocket/.test(host)) return 'Spocket'
  if (/zendrop/.test(host)) return 'Zendrop'
  if (/dsers/.test(host)) return 'DSers'
  return null
}

/**
 * Reads a pasted supplier product link through the same renderer, so the import
 * list gets the real title, photo and price of the exact page the seller pasted.
 */
export async function fetchSupplierUrl(raw: string): Promise<ImportedSource> {
  const url = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`
  const host = new URL(url).hostname.replace(/^www\./, '')
  const supplier = supplierForHost(host) ?? 'AliExpress'
  const text = await readPage(url)

  if (isBlocked(text)) throw new Error(`${host} blocked the read — open the link and copy the title, or try another supplier`)

  const headingTitle = /\*\*(?:Image \d+: )?(.+?)\*\*/s.exec(text)?.[1]
  const title = decode(
    (/^Title:\s*(.+)$/m.exec(text)?.[1] ?? headingTitle ?? '')
      .replace(/\s*[-|–]\s*(AliExpress|Alibaba\.com|1688\.com).*$/i, ''),
  )
  const image = [...text.matchAll(/!\[Image\s+\d+(?::\s*[^\]]*)?\]\((https:\/\/[^)\s]+)\)/g)]
    .map(match => match[1])
    .find(candidate => /\.(jpe?g|png|webp|avif)/i.test(candidate)
      && !/(alicdn|aliexpress-media)\.com\/[^?]*\/\d{2,3}x\d{2,3}\./i.test(candidate)
      && !/@img\//i.test(candidate)) ?? ''

  const dollars = [...text.matchAll(/\$\s?([\d][\d,.]*)/g)].map(match => money(match[1])).filter(Boolean)
  const price = dollars[0] ?? 0

  return {
    title: title || `${supplier} product`,
    image: proxiedImage(image),
    price,
    supplier,
    url,
  }
}

/**
 * A pasted product page in the same shape as a live search row, so one card can
 * render it. The price is whatever the page itself published; when the page hides
 * it the card says so instead of guessing.
 */
export function trendFromSource(source: ImportedSource): TrendProduct {
  const retail = source.price > 0 ? suggestedRetail(source.price) : 0
  return {
    id: `url-${hash(source.url || source.title)}`,
    index: hash(source.title) % 97,
    title: source.title,
    image: source.image || PLACEHOLDER,
    gallery: [source.image || PLACEHOLDER],
    market: 'USA',
    marketBadge: 'Pasted listing',
    collections: ['in-demand'],
    supplier: source.supplier,
    supplierSku: `URL-${hash(source.title).toString(36).toUpperCase().slice(0, 6)}`,
    connector: 'url-import',
    cost: source.price,
    retail,
    marginPct: retail > 0 ? Math.round((retail / source.price - 1) * 100) / 100 : 0,
    deliveryDays: [9, 14],
    weightGrams: 0,
    rating: 0,
    orders: 0,
    specs: [
      { label: 'Read from', value: new URL(source.url).hostname.replace(/^www\./, '') },
      { label: 'Source', value: `${source.supplier} product page` },
      { label: 'Minimum order', value: '1 unit' },
    ],
    url: source.url,
    warehouses: ['China'],
  }
}

/* ------------------------------------------------------- shared live feed */

const FEED_KEY = `${KEYS.settings}.liveFeed.v${CACHE_VERSION}`
const INDEX_KEY = `${KEYS.settings}.liveIndex.v${CACHE_VERSION}`
const INDEX_LIMIT = 800

export type LiveFeedState = {
  items: TrendProduct[]
  loading: boolean
  error: string
}

type FeedSnapshot = { at: number; items: TrendProduct[] }

function readFeedSnapshot(): FeedSnapshot | null {
  const saved = getStored<FeedSnapshot | null>(FEED_KEY, null)
  return saved && Array.isArray(saved.items) && saved.items.length > 0 ? saved : null
}

const initialFeed = readFeedSnapshot()
let feedState: LiveFeedState = {
  items: initialFeed?.items ?? [],
  loading: !initialFeed || Date.now() - initialFeed.at >= TTL_TRENDING,
  error: '',
}

const feedListeners = new Set<() => void>()
let feedRequest: Promise<void> | null = null

/** Products this browser has already read, keyed by the id saved in favourites. */
function readIndex(): Record<string, TrendProduct> {
  return getStored<Record<string, TrendProduct>>(INDEX_KEY, {})
}

function saveIndex(items: TrendProduct[]) {
  if (items.length === 0) return
  const map = readIndex()
  for (const item of items) map[item.id] = item
  setStored(INDEX_KEY, Object.fromEntries(Object.entries(map).slice(-INDEX_LIMIT)))
}

/** A live product read earlier, so a favourite or cart line still opens. */
export function liveProductById(id: string): TrendProduct | null {
  return readIndex()[id] ?? feedState.items.find(item => item.id === id) ?? null
}

function publish(next: LiveFeedState) {
  feedState = next
  feedListeners.forEach(listener => listener())
}

export function getLiveFeed(): LiveFeedState {
  return feedState
}

export function subscribeLiveFeed(listener: () => void) {
  feedListeners.add(listener)
  return () => { feedListeners.delete(listener) }
}

/**
 * Reads the browsing feed once for the whole page. The home hot picks, the top
 * bar camera matches, the workspace thumbnails and the app workspaces all share
 * this snapshot, so opening several views never triggers several supplier reads.
 */
export function ensureLiveFeed(): Promise<void> {
  const saved = readFeedSnapshot()
  if (saved && Date.now() - saved.at < TTL_TRENDING) {
    if (feedState.loading || feedState.items.length === 0) {
      publish({ items: saved.items, loading: false, error: '' })
    }
    return Promise.resolve()
  }
  if (feedRequest) return feedRequest
  if (!feedState.loading) publish({ ...feedState, loading: true, error: '' })

  feedRequest = searchLive('', { trending: true })
    .then(result => {
      if (result.items.length > 0) {
        setStored<FeedSnapshot>(FEED_KEY, { at: Date.now(), items: result.items })
        publish({ items: result.items, loading: false, error: '' })
        return
      }
      const reason = result.statuses.find(status => !status.ok)?.message ?? 'the suppliers returned no products'
      publish({ items: feedState.items, loading: false, error: reason })
    })
    .catch(error => {
      publish({
        items: feedState.items,
        loading: false,
        error: error instanceof Error ? error.message : 'the supplier feeds did not answer',
      })
    })
    .finally(() => { feedRequest = null })
  return feedRequest
}

/** Shared live feed: a saved snapshot renders instantly, then one refresh runs. */
export function useLiveFeed(): LiveFeedState {
  const state = useSyncExternalStore(subscribeLiveFeed, getLiveFeed, getLiveFeed)
  useEffect(() => { void ensureLiveFeed() }, [])
  return state
}
