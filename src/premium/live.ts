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
import type { SupplierId, TrendProduct } from './catalog'
import {
  decode, dedupeRows, isBlocked, money, parseSupplierPage,
  type LiveRow, type LiveSupplierName,
} from '../../api/_liveParse'

export type { LiveSupplierName }

const READER = 'https://r.jina.ai/'
const CACHE_KEY = `${KEYS.settings}.liveSearch`
const TTL_SEARCH = 15 * 60 * 1000
const TTL_TRENDING = 60 * 60 * 1000
/* Bumped whenever the parsers change, so an old snapshot is never replayed. */
const CACHE_VERSION = 13
const PLACEHOLDER = '/products/packaging-open.jpg'
/** AliExpress pages the browser fallback reads; the reader's per-minute cap makes
 *  more than a few pointless. The proxy reads its own pages. */
const BROWSER_PAGES = 3

/**
 * Suppliers the app can read at all. Made-in-China is read by the server proxy
 * only: its site sends no CORS header, so a browser fetch can never reach it.
 */
export const LIVE_SUPPLIERS = ['AliExpress', 'Alibaba', 'Made-in-China', 'Banggood'] as const


/**
 * Supplier photos are hotlink-protected on some networks, so every remote image
 * goes through a free, keyless image proxy that returns a plain JPEG.
 */
export function proxiedImage(url: string): string {
  if (!url) return PLACEHOLDER
  if (!/alicdn|aliexpress-media|alibaba|1688|staticbg|banggood/.test(url)) return url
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

/** Debounce-friendly cache read: a hit means no network request at all. */
function cached(key: string, ttl: number): CacheEntry | null {
  const entry = cache()[key]
  if (!entry) return null
  return Date.now() - entry.at < ttl ? entry : null
}

async function readPage(target: string, signal?: AbortSignal): Promise<string> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 30000)
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort)
  try {
    const response = await fetch(`${READER}${target}`, {
      headers: { Accept: 'text/plain' },
      signal: controller.signal,
    })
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
  AliExpress: 'ae', Alibaba: 'alb', 'Made-in-China': 'mic', Banggood: 'bg',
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
export function toTrendProduct(row: Row): TrendProduct {
  const image = proxiedImage(row.image)
  return {
    id: `live-${supplierCode(row.supplier)}-${row.id}`,
    index: hash(row.id) % 97,
    title: row.title,
    image,
    gallery: [image],
    market: 'USA',
    marketBadge: row.sold ?? 'Live',
    collections: ['in-demand'],
    supplier: row.supplier,
    supplierSku: supplierSku(row),
    connector: 'live',
    cost: row.price,
    retail: suggestedRetail(row.price),
    marginPct: Math.round((suggestedRetail(row.price) / row.price - 1) * 100) / 100,
    deliveryDays: [9, 14],
    weightGrams: 0,
    rating: row.rating ?? 0,
    orders: row.soldCount ?? 0,
    specs: [
      { label: 'Ships from', value: 'China supplier warehouse' },
      { label: 'Source', value: `${row.supplier} live listing` },
      { label: 'Minimum order', value: row.moq ?? '1 unit' },
      { label: 'Warranty', value: 'Supplier policy applies' },
      { label: 'Snapshot', value: row.wasPrice ? `Was $${row.wasPrice.toFixed(2)}` : 'Live price' },
    ],
    url: row.url,
    moqUnits: moqAtLeastTwo(row.moq),
    warehouses: ['China'],
  }
}

/* ---------------------------------------------------------------- search */

const slug = (term: string) => encodeURIComponent(term.trim().toLowerCase().replace(/\s+/g, '-'))

const targetFor = (supplier: SupplierId, term: string, page = 1) => {
  if (supplier === 'Alibaba') return `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(term)}`
  if (supplier === 'Banggood') return `https://www.banggood.com/search/${encodeURIComponent(term.trim().toLowerCase().replace(/\s+/g, '-'))}.html`
  return `https://www.aliexpress.us/w/wholesale-${slug(term)}.html?page=${page}`
}

type SearchOptions = {
  supplier?: SupplierId | 'all'
  signal?: AbortSignal
  /** Browsing (no keyword): merge a few trending keywords, cache for an hour. */
  trending?: boolean
  /** Ignore the saved snapshot and read the storefronts again. */
  force?: boolean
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
): Promise<{ result: LiveResult | null; note: string }> {
  try {
    const response = await apiFetch('/api/live-search', {
      method: 'POST',
      body: JSON.stringify({ q: keyword, supplier, trending }),
      signal,
    })
    const payload = (await response.json().catch(() => null)) as ProxyPayload | null
    if (!response.ok || !payload || payload.ok === false) {
      const reason = payload?.error
        ?? (response.status === 401 ? 'sign in to use the server proxy' : `no reply from /api/live-search (${response.status})`)
      return { result: null, note: reason }
    }
    const items = (payload.items ?? []).map(row => toTrendProduct(row as Row))
    if (items.length === 0) {
      return { result: null, note: payload.statuses?.find(status => status.message)?.message ?? 'the supplier pages returned no products' }
    }
    const cachedAt = typeof payload.cachedAt === 'number' ? payload.cachedAt : 0
    return {
      result: {
        items,
        statuses: payload.statuses ?? [],
        fetchedAt: cachedAt || Date.now(),
        source: 'server',
        pagesRead: payload.pagesRead ?? 0,
        ...(cachedAt ? { cached: true } : {}),
      },
      note: '',
    }
  } catch (error) {
    if (signal?.aborted) throw error
    return { result: null, note: error instanceof Error ? error.message : 'the search proxy did not answer' }
  }
}

/**
 * Runs the keyword against the live suppliers. The proxy reads first; only when
 * it is unavailable does this browser read the storefronts, and then the result
 * carries `source: 'browser'` so the page can state its cap. One supplier
 * failing never blanks the page: its status says why and the others still answer.
 */
export async function searchLive(term: string, options: SearchOptions = {}): Promise<LiveResult> {
  const keyword = term.trim()
  const trending = options.trending ?? !keyword
  const supplier = options.supplier ?? 'all'
  const cacheKey = `live${CACHE_VERSION}:${supplier}:${trending ? 'trending' : keyword.toLowerCase()}`
  const ttl = trending ? TTL_TRENDING : TTL_SEARCH

  const entry = options.force ? null : cached(cacheKey, ttl)
  if (entry) {
    saveIndex(entry.items)
    return {
      items: entry.items,
      fetchedAt: entry.at,
      source: entry.source ?? 'browser',
      pagesRead: entry.pages ?? 0,
      cached: true,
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

  const proxy = await readThroughProxy(keyword, supplier, trending, options.signal)
  if (proxy.result) {
    saveCache(cacheKey, proxy.result.items, 'server', proxy.result.pagesRead)
    saveIndex(proxy.result.items)
    return proxy.result
  }

  /* Browser fallback: Made-in-China cannot be fetched here at all. */
  const targets = LIVE_SUPPLIERS.filter(id => id !== 'Made-in-China' && (supplier === 'all' || id === supplier))

  /* AliExpress gives about ten real cards per keyword page, so a browser search
     walks the first pages of the keyword (the reader caps a visitor at roughly
     twenty reads a minute). Alibaba answers one page, when it answers at all. */
  const terms = trending ? TRENDING_TERMS : [keyword]
  const pages = trending ? 1 : BROWSER_PAGES
  const jobs: { supplier: LiveSupplierName; term: string; page: number }[] = []
  for (const id of targets) {
    if (id === 'Alibaba' || id === 'Banggood') { jobs.push({ supplier: id, term: terms[0], page: 1 }); continue }
    for (const value of terms) {
      for (let page = 1; page <= pages; page += 1) jobs.push({ supplier: id, term: value, page })
    }
  }

  /*
   * One page at a time, with a short gap. Supplier storefronts (and the public
   * reader in front of them) drop a burst of parallel reads as “under
   * maintenance”, which is what used to leave a search with ten products; read
   * in sequence and every keyword page comes back in full.
   */
  const outcomes: { supplier: LiveSupplierName; page: number; rows: Row[]; error: string }[] = []
  for (const job of jobs) {
    if (options.signal?.aborted) break
    if (outcomes.length > 0) await new Promise(resolve => window.setTimeout(resolve, 700))
    try {
      const text = await readPage(targetFor(job.supplier, job.term, job.page), options.signal)
      outcomes.push({ ...job, rows: parseSupplierPage(job.supplier, text), error: '' })
    } catch (error) {
      if (options.signal?.aborted) throw error
      outcomes.push({ ...job, rows: [], error: error instanceof Error ? error.message : 'the supplier did not answer' })
    }
  }

  const rows = dedupeRows(outcomes.flatMap(outcome => outcome.rows))
  const items = rows.map(toTrendProduct)
  const pagesRead = outcomes.filter(outcome => outcome.rows.length > 0).length
  if (items.length > 0) saveCache(cacheKey, items, 'browser', pagesRead)
  saveIndex(items)

  const statuses: LiveStatus[] = LIVE_SUPPLIERS
    .filter(id => supplier === 'all' || id === supplier)
    .map(id => {
      if (id === 'Made-in-China') {
        return {
          supplier: id,
          count: 0,
          ok: false,
          message: 'read by the server proxy only — a browser cannot fetch this site',
        }
      }
      const mine = outcomes.filter(outcome => outcome.supplier === id)
      /* Count what survived de-duplication, so the chip agrees with the result
         total instead of adding up overlapping pages. */
      const count = items.filter(item => item.supplier === id).length
      const failed = mine.find(outcome => outcome.error)
      return {
        supplier: id,
        count,
        ok: count > 0,
        message: count > 0 ? `${count} live products` : failed ? `unreachable (${failed.error})` : 'no live match for that keyword',
      }
    })

  return { items, statuses, fetchedAt: Date.now(), source: 'browser', pagesRead, proxyNote: proxy.note }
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
