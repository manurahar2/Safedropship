/**
 * Live-search rows as sourcing results — the mapping shared by the routes that
 * read supplier pages themselves (`/api/search-products`, `/api/discover-products`).
 *
 * Both routes need the same three things: the adapter id for a live supplier, one
 * row as a `SourcedProduct` with its published fields untouched, and one reading
 * pass that keeps only relevant rows. Keeping it here means the two routes cannot
 * drift apart in what a live row looks like.
 */

import { runLiveSearch } from './_liveSearch.js'
import { rankRows } from '../src/premium/relevance.js'
import type {
  LiveSupplierId, SourcedProduct, SupplierStatus,
} from './_suppliers.js'
import type { LiveRow, LiveSupplierName } from './_liveParse.js'

/** The live page search names its suppliers, the adapters use ids. */
export const LIVE_IDS: Record<LiveSupplierName, LiveSupplierId> = {
  'Amazon': 'amazon',
  'AliExpress': 'aliexpress',
  'Alibaba': 'alibaba',
  '1688': '1688',
  'CJ Dropshipping': 'cj',
  'Made-in-China': 'made-in-china',
  'Banggood': 'banggood',
  'LightInTheBox': 'lightinthebox',
  'DHgate': 'dhgate',
  'Temu': 'temu',
  'Global Sources': 'global-sources',
  'Spocket': 'spocket',
  'Zendrop': 'zendrop',
}

/** The live-search supplier that answers for an adapter id, when there is one. */
export const LIVE_NAMES: Partial<Record<string, LiveSupplierName>> = {
  aliexpress: 'AliExpress',
  alibaba: 'Alibaba',
  '1688': '1688',
  cj: 'CJ Dropshipping',
}

/** One live-search row as a sourcing result, keeping every published field as-is. */
export const fromLiveRow = (row: LiveRow): SourcedProduct => {
  const supplier = LIVE_IDS[row.supplier]
  const moq = row.moq ? Number(String(row.moq).replace(/[^0-9.]/g, '')) : 0
  return {
    id: `${supplier}-${row.id || row.url}`,
    title: row.title,
    image: row.image,
    images: row.image ? [row.image] : [],
    supplier,
    supplierLabel: row.supplier,
    price: row.price,
    shipping: 0,
    moq: Number.isFinite(moq) && moq > 0 ? moq : undefined,
    rating: row.rating,
    sold: row.sold,
    variants: [],
    url: row.url,
    live: true,
  }
}

export type LivePass = {
  relevant: SourcedProduct[]
  statuses: SupplierStatus[]
}

/**
 * One page-reading pass for a keyword, mapped onto sourcing results. Repeated by
 * the callers when the reader drops every page of the first pass.
 */
export async function livePass(
  options: { q: string; supplier: LiveSupplierName | 'all' },
  allowed: Set<LiveSupplierName>,
  query: string,
): Promise<LivePass> {
  const live = await runLiveSearch(options).catch(() => null)
  if (!live) return { relevant: [], statuses: [] }

  const usable = live.items.filter(row => allowed.has(row.supplier) && row.title && row.url)
  /* A supplier that answered with only its keyword page is not a product: those
     rows are dropped unless that page is all the keyword got. */
  const products = usable.filter(row => !row.collection)
  const rows = products.length > 0 ? products : usable
  const seenLive = new Set<string>()
  const mapped: SourcedProduct[] = []
  for (const row of rows) {
    if (seenLive.has(row.url)) continue
    seenLive.add(row.url)
    mapped.push(fromLiveRow(row))
  }

  const statuses: SupplierStatus[] = live.statuses
    .filter(status => allowed.has(status.supplier))
    .map(status => ({
      id: LIVE_IDS[status.supplier],
      label: status.supplier,
      ok: status.count > 0,
      mode: status.count > 0 ? 'live' as const : 'catalog' as const,
      message: status.message,
      results: status.count,
    }))

  return { relevant: rankRows(mapped, query), statuses }
}
