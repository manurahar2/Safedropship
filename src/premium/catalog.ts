/**
 * The supplier catalogue's shared types, browsing categories and URL helpers.
 *
 * No product is generated here. Every card the app shows is read from a live
 * supplier page (see `live.ts`), so nothing on screen carries an invented price,
 * rating or order count: a value the supplier did not publish stays at zero and
 * the card says so.
 */

import type { WarehouseCountry } from './shipping'

export type CollectionId =
  | 'regular' | 'available' | 'in-demand' | 'premium'
  | 'festivals' | 'occasion' | 'seasonal' | 'new-arrival'

export type MarketId = 'USA' | 'UK' | 'Canada' | 'Australia' | 'Europe'
export type SupplierId =
  | 'AliExpress' | 'Alibaba' | 'Made-in-China' | 'Banggood' | '1688' | 'DHgate' | 'Temu'
  | 'LightInTheBox' | 'Global Sources' | 'CJ Dropshipping' | 'Spocket' | 'Zendrop'
  | 'DSers' | 'China Direct Factories' | 'Deezer' | 'AutoDS'

export type TrendProduct = {
  id: string
  index: number
  title: string
  image: string
  gallery: string[]
  market: MarketId
  marketBadge: string
  collections: CollectionId[]
  supplier: SupplierId
  supplierSku: string
  connector: string
  cost: number
  retail: number
  marginPct: number
  deliveryDays: [number, number]
  weightGrams: number
  rating: number
  orders: number
  specs: { label: string; value: string }[]
  /** Real supplier listing a live product was read from. */
  url?: string
  /** Real supplier warehouses, when the feed knows them. */
  warehouses?: WarehouseCountry[]
  /** Units the supplier requires per order, when it is more than one. */
  moqUnits?: number
}

export const COLLECTIONS: { id: CollectionId; label: string; blurb: string }[] = [
  { id: 'regular', label: 'Regular', blurb: 'Everyday essentials that restock predictably.' },
  { id: 'available', label: 'Available', blurb: 'Ready to ship from in-stock warehouse lanes.' },
  { id: 'in-demand', label: 'In Demand', blurb: 'Viral hot-sellers climbing across markets.' },
  { id: 'premium', label: 'Premium', blurb: 'High-ticket, high-margin luxury picks.' },
  { id: 'festivals', label: 'Festivals', blurb: 'Holiday and festival bestsellers.' },
  { id: 'occasion', label: 'Occasion', blurb: 'Gifting, wedding and party products.' },
  { id: 'seasonal', label: 'Seasonal Collections', blurb: 'Seasonal gear curated for the quarter.' },
  { id: 'new-arrival', label: 'New Arrival', blurb: 'Fresh drops added this week.' },
]

/**
 * The keyword each category browses on the suppliers. A chip searches the phrase
 * the storefronts actually answer — “In Demand” is a label, not a product — so
 * every category works for every supplier instead of returning nothing.
 */
export const CATEGORY_TERMS: Record<CollectionId, string> = {
  regular: 'home essentials',
  available: 'best sellers',
  'in-demand': 'trending products',
  premium: 'gift set',
  festivals: 'festival decorations',
  occasion: 'party decorations',
  seasonal: 'seasonal decor',
  'new-arrival': 'new arrivals',
}

export const MARKETS: MarketId[] = ['USA', 'UK', 'Canada', 'Australia', 'Europe']
export const SUPPLIERS: SupplierId[] = ['AliExpress', 'Alibaba', '1688', 'CJ Dropshipping', 'Made-in-China', 'DHgate', 'Banggood', 'LightInTheBox', 'Temu', 'Global Sources', 'Spocket', 'Zendrop', 'DSers', 'China Direct Factories']

const supplierHosts: { host: RegExp; supplier: SupplierId }[] = [
  { host: /aliexpress/i, supplier: 'AliExpress' },
  { host: /alibaba/i, supplier: 'Alibaba' },
  { host: /made-in-china/i, supplier: 'Made-in-China' },
  { host: /banggood/i, supplier: 'Banggood' },
  { host: /1688/i, supplier: '1688' },
  { host: /dhgate/i, supplier: 'DHgate' },
  { host: /temu/i, supplier: 'Temu' },
  { host: /lightinthebox/i, supplier: 'LightInTheBox' },
  { host: /globalsources/i, supplier: 'Global Sources' },
  { host: /cjdropshipping|cjdrop/i, supplier: 'CJ Dropshipping' },
  { host: /spocket/i, supplier: 'Spocket' },
  { host: /zendrop/i, supplier: 'Zendrop' },
  { host: /dsers/i, supplier: 'DSers' },
  { host: /deezer/i, supplier: 'Deezer' },
  { host: /autods/i, supplier: 'AutoDS' },
]

/** Detects a supplier from a pasted product URL so search can target that feed. */
export function supplierFromQuery(query: string): SupplierId | null {
  return supplierHosts.find(entry => entry.host.test(query))?.supplier ?? null
}

/* ------------------------------------------------------------------ */
/* URL + keyword intelligence                                          */
/* ------------------------------------------------------------------ */

const URL_FEEDS: { host: RegExp; label: string; supplier: SupplierId | null }[] = [
  { host: /aliexpress\./i, label: 'AliExpress', supplier: 'AliExpress' },
  { host: /alibaba\./i, label: 'Alibaba', supplier: 'Alibaba' },
  { host: /made-in-china\./i, label: 'Made-in-China', supplier: 'Made-in-China' },
  { host: /banggood\./i, label: 'Banggood', supplier: 'Banggood' },
  { host: /1688\./i, label: '1688', supplier: '1688' },
  { host: /dhgate\./i, label: 'DHgate', supplier: 'DHgate' },
  { host: /temu\./i, label: 'Temu', supplier: 'Temu' },
  { host: /lightinthebox\./i, label: 'LightInTheBox', supplier: 'LightInTheBox' },
  { host: /globalsources\./i, label: 'Global Sources', supplier: 'Global Sources' },
  { host: /cjdropshipping\.|cjdrop\./i, label: 'CJ Dropshipping', supplier: 'CJ Dropshipping' },
  { host: /spocket\./i, label: 'Spocket', supplier: 'Spocket' },
  { host: /zendrop\./i, label: 'Zendrop', supplier: 'Zendrop' },
  { host: /dsers\./i, label: 'DSers', supplier: 'DSers' },
  { host: /deezer\./i, label: 'Deezer', supplier: 'Deezer' },
  { host: /autods\./i, label: 'AutoDS', supplier: 'AutoDS' },
]

const titleCase = (value: string) => value.replace(/\b[a-z]/g, letter => letter.toUpperCase())

/** Lowercase, dash separated form used inside saved product ids. */
export function slugifyQuery(query: string): string {
  return query.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
}

export type UrlSearchMeta = { label: string; host: string; supplier: SupplierId | null; title: string }

/** Recognises a pasted supplier or marketplace product URL. */
export function isProductUrl(query: string): boolean {
  const raw = query.trim()
  if (!raw) return false
  return /^(https?:\/\/)?(www\.)?(m\.)?(aliexpress|alibaba|1688|cjdropshipping|cjdrop|dsers|deezer|autods|made-in-china|banggood|dhgate|temu|lightinthebox|globalsources|spocket|zendrop)\.[a-z0-9.]+/i.test(raw)
}

/** Pulls the supplier feed, host and a readable product title out of a pasted URL. */
export function urlSearchMeta(query: string): UrlSearchMeta | null {
  const raw = query.trim()
  if (!raw) return null
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  let host = ''
  let path = ''
  try {
    const parsed = new URL(withScheme)
    host = parsed.hostname.replace(/^www\.|^m\./, '')
    path = decodeURIComponent(parsed.pathname)
  } catch {
    return null
  }
  const feed = URL_FEEDS.find(entry => entry.host.test(host))
  if (!feed) return null
  const slug = path.split('/').filter(Boolean).pop() ?? ''
  const words = slug
    .replace(/\.(html?|htm)$/i, '')
    .replace(/[-_+]+/g, ' ')
    .replace(/\b\d{4,}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 70)
  const title = words.length > 3 ? titleCase(words) : `${feed.label} product`
  return { label: feed.label, host, supplier: feed.supplier, title }
}

/** Margin on the suggested retail, from the saved row's markup. */
export function marginPercent(product: TrendProduct): number {
  return product.marginPct > 0 ? Math.round((product.marginPct / (1 + product.marginPct)) * 100) : 0
}
