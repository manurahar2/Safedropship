/**
 * The multi-supplier trending catalogue.
 *
 * Products are generated deterministically from an index, so a card opened from
 * the grid, a favourite restored from localStorage and a "View More" batch all
 * resolve to the same record. The API-shaped fields (supplier SKU, source feed,
 * connector) are here so live supplier feeds can replace `buildProduct` later
 * without touching a single component.
 */

import type { WarehouseCountry } from './shipping'

export type CollectionId =
  | 'regular' | 'available' | 'in-demand' | 'premium'
  | 'festivals' | 'occasion' | 'seasonal' | 'new-arrival'

export type MarketId = 'USA' | 'UK' | 'Canada' | 'Australia' | 'Europe'
export type SupplierId =
  | 'AliExpress' | 'Alibaba' | 'Made-in-China' | 'Banggood' | '1688' | 'DHgate' | 'Temu'
  | 'LightInTheBox' | 'Global Sources' | 'CJ Dropshipping' | 'Spocket' | 'Zendrop'
  | 'DSers' | 'China Direct Factories'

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

export const MARKETS: MarketId[] = ['USA', 'UK', 'Canada', 'Australia', 'Europe']
export const SUPPLIERS: SupplierId[] = ['AliExpress', 'Alibaba', '1688', 'CJ Dropshipping', 'DSers', 'China Direct Factories']

const IMAGES = [
  'blender', 'charging-stand', 'docking-station', 'fitness-band', 'utensils',
  'cat-automobiles', 'cat-bags-shoes', 'cat-computer-office', 'cat-consumer-electronics',
  'cat-health-beauty', 'cat-home-garden', 'cat-home-improvement', 'cat-jewelry-watches',
  'cat-mens-clothing', 'cat-pet-supplies', 'cat-phones-accessories', 'cat-sports-outdoors',
  'cat-toys-kids', 'cat-womens-clothing', 'packaging-open',
]

const NOUNS = [
  'LED Sunset Projector', 'Portable Blender Pro', 'Magnetic Charging Stand', 'Smart Fitness Band',
  'Silicone Utensil Set', 'Cordless Hair Curler', 'Mini Humidifier', 'Pet Grooming Brush',
  'Wireless Earbuds', 'Foldable Laptop Stand', 'Ceramic Diffuser', 'Heated Eye Mask',
  'Travel Organizer', 'Insulated Tumbler', 'Posture Corrector', 'LED Strip Kit',
  'Digital Luggage Scale', 'Massage Gun Mini', 'Bluetooth Tracker', 'Kitchen Scale',
  'Car Phone Mount', 'Yoga Resistance Set', 'Ring Light Pro', 'Electric Lint Remover',
  'Neck Massager', 'Desk Cable Organizer', 'Silicone Baking Mats', 'Kids Puzzle Cube',
  'Jewelry Travel Case', 'Reusable Produce Bags', 'Smart Water Bottle', 'Beard Trimmer',
  'Portable Steamer', 'Acrylic Nail Kit', 'Cord Organizer Box', 'Camping Lantern',
]

const ADJECTIVES = [
  'Aurora', 'Nova', 'Luxe', 'Prime', 'Air', 'Flex', 'Eco', 'Smart', 'Ultra', 'Metro',
  'Zen', 'Titan', 'Vivid', 'Pure', 'Swift', 'Onyx',
]

const MARKETS_BY_INDEX: MarketId[] = ['USA', 'UK', 'Canada', 'Australia', 'Europe']
const MARKET_BADGES: Record<MarketId, string> = {
  USA: 'USA Hot', UK: 'UK Top', Canada: 'CA Trending', Australia: 'AU Viral', Europe: 'EU Viral',
}

const SUPPLIER_CONNECTORS: Partial<Record<SupplierId, string>> = {
  AliExpress: '/api/suppliers/aliexpress/products',
  Alibaba: '/api/suppliers/alibaba/products',
  'Made-in-China': '/api/live-search',
  Banggood: '/api/live-search',
  '1688': '/api/suppliers/1688/products',
  'CJ Dropshipping': '/api/suppliers/cj/products',
  DSers: '/api/suppliers/dsers/products',
  'China Direct Factories': '/api/suppliers/direct/products',
}
const connectorFor = (supplier: SupplierId) => SUPPLIER_CONNECTORS[supplier] ?? '/api/live-search'

const MARGIN_BADGES = ['Best Seller', 'Hot Pick', 'Viral', 'High Margin', 'Top Rated']

const seedFor = (index: number) => {
  const x = Math.sin(index * 12.9898 + 78.233) * 43758.5453
  return Math.abs(x - Math.floor(x))
}

const pick = <T,>(list: T[], value: number) => list[Math.floor(value * list.length) % list.length]

export function buildProduct(index: number): TrendProduct {
  const s1 = seedFor(index + 1)
  const s2 = seedFor(index * 3 + 7)
  const s3 = seedFor(index * 5 + 13)
  const s4 = seedFor(index * 7 + 29)
  const s5 = seedFor(index * 13 + 5)
  const supplier = SUPPLIERS[Math.floor(s3 * SUPPLIERS.length)]
  const market = MARKETS_BY_INDEX[Math.floor(s2 * MARKETS_BY_INDEX.length)]
  const noun = NOUNS[index % NOUNS.length]
  const adjective = ADJECTIVES[Math.floor(index / NOUNS.length) % ADJECTIVES.length]
  const cost = Math.round((1.4 + s1 * 46) * 100) / 100
  const marginPct = Math.round((1.35 + s2 * 2.1) * 100) / 100
  const retail = Math.round(cost * (1 + marginPct) * 100) / 100
  const primaryCollection = COLLECTIONS[Math.floor(s4 * COLLECTIONS.length)].id
  const collections: CollectionId[] = [primaryCollection]
  if (index % 4 === 0 && primaryCollection !== 'new-arrival') collections.push('new-arrival')
  if (index % 5 === 0 && primaryCollection !== 'available') collections.push('available')
  const image = `/products/${pick(IMAGES, s1)}.jpg`
  const gallery = [
    image,
    `/products/${pick(IMAGES, s2)}.jpg`,
    `/products/${pick(IMAGES, s3)}.jpg`,
    `/products/${pick(IMAGES, s4)}.jpg`,
    image,
  ]
  const minDays = 3 + Math.floor(s2 * 9)
  return {
    id: `tp-${String(index).padStart(5, '0')}`,
    index,
    title: `${adjective} ${noun}`,
    image,
    gallery,
    market,
    marketBadge: MARKET_BADGES[market],
    collections,
    supplier,
    supplierSku: `SD-${supplier.replace(/[^A-Z]/g, '').slice(0, 2)}-${String(index + 1).padStart(5, '0')}`,
    connector: connectorFor(supplier),
    cost,
    retail,
    marginPct,
    deliveryDays: [minDays, minDays + 4],
    weightGrams: 80 + Math.floor(s3 * 1300),
    rating: Math.round((3.9 + s4 * 1.1) * 10) / 10,
    orders: 240 + Math.floor(s5 * 92000),
    specs: [
      { label: 'Ships from', value: supplier === 'China Direct Factories' ? 'Factory · Shenzhen' : `${supplier} warehouse` },
      { label: 'Packaging', value: 'Blind-safe neutral carton' },
      { label: 'MOQ', value: index % 3 === 0 ? '1 unit' : '5 units' },
      { label: 'Warranty', value: '90-day supplier warranty' },
      { label: 'Trend signal', value: MARGIN_BADGES[index % MARGIN_BADGES.length] },
    ],
  }
}

const batchCache = new Map<number, TrendProduct>()

export function productByIndex(index: number): TrendProduct {
  const cached = batchCache.get(index)
  if (cached) return cached
  const product = buildProduct(index)
  batchCache.set(index, product)
  return product
}

export function products(start: number, count: number): TrendProduct[] {
  return Array.from({ length: count }, (_, offset) => productByIndex(start + offset))
}

export function productById(id: string): TrendProduct | null {
  const generated = /^tpq-(.+)-(\d+)$/.exec(id)
  if (generated) return buildSearchProduct(generated[1].replace(/-/g, ' '), Number(generated[2]))
  const match = /^tp-(\d+)$/.exec(id)
  if (!match) return null
  return productByIndex(Number(match[1]))
}

export type CatalogFilters = {
  query: string
  collection: CollectionId | 'all'
  market: MarketId | 'all'
  supplier: SupplierId | 'all'
  sort: 'trending' | 'margin' | 'shipping' | 'cost'
}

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
  { host: /amazon\.|amzn\./i, label: 'Amazon', supplier: null },
]

const titleCase = (value: string) => value.replace(/\b[a-z]/g, letter => letter.toUpperCase())

/** Lowercase, dash separated form used inside generated search product ids. */
export function slugifyQuery(query: string): string {
  return query.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48)
}

export type UrlSearchMeta = { label: string; host: string; supplier: SupplierId | null; title: string }

/** Recognises a pasted supplier or marketplace product URL. */
export function isProductUrl(query: string): boolean {
  const raw = query.trim()
  if (!raw) return false
  return /^(https?:\/\/)?(www\.)?(m\.)?(aliexpress|alibaba|1688|cjdropshipping|cjdrop|dsers|amazon|amzn|made-in-china|banggood|dhgate|temu|lightinthebox|globalsources|spocket|zendrop)\.[a-z0-9.]+/i.test(raw)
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

/**
 * Deterministic "AI matched" product used when a keyword has no catalogue
 * title and when a supplier URL is pasted. The id encodes the words so a
 * favourite or cart line still resolves after a refresh.
 */
export function buildSearchProduct(query: string, index: number): TrendProduct {
  const meta = urlSearchMeta(query)
  const cleaned = (meta ? meta.title : query.replace(/https?:\/\/\S+/gi, ' '))
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
  const label = titleCase(cleaned) || 'Quick Import Pick'
  const slug = slugifyQuery(label) || 'match'
  const base = buildProduct(index + 11)
  const supplier = meta?.supplier ?? SUPPLIERS[index % SUPPLIERS.length]
  const market = MARKETS[index % MARKETS.length]
  const variant = ['Pro', 'Max', 'Lite', 'Plus', 'Ultra', 'Prime'][index % 6]
  const pack = ['Bundle', 'Kit', 'Set', 'Pack', 'Series'][index % 5]
  return {
    ...base,
    id: `tpq-${slug}-${index}`,
    title: `${label} · ${variant} ${pack}`,
    market,
    marketBadge: MARKET_BADGES[market],
    collections: ['in-demand', 'new-arrival'],
    supplier,
    supplierSku: `SD-${supplier.replace(/[^A-Z]/g, '').slice(0, 2)}-Q${String(index + 1).padStart(4, '0')}`,
    connector: connectorFor(supplier),
    specs: [
      { label: 'Source', value: meta ? `${meta.label} URL import` : 'AI keyword match' },
      ...base.specs.slice(1),
    ],
  }
}

/**
 * Matches title, category/collection, supplier (including short aliases such
 * as CJ or 1688), SKU, connector and market tags. Every keyword token must
 * appear somewhere, so “led projector” matches the full title.
 */
export function filterProduct(product: TrendProduct, filters: CatalogFilters): boolean {
  if (filters.collection !== 'all' && !product.collections.includes(filters.collection)) return false
  if (filters.market !== 'all' && product.market !== filters.market) return false
  if (filters.supplier !== 'all' && product.supplier !== filters.supplier) return false
  const query = filters.query.trim().toLowerCase()
  if (!query) return true
  const detected = supplierFromQuery(query)
  if (detected) return product.supplier === detected
  const tokens = query.split(/\s+/).filter(Boolean)
  const haystack = [
    product.title,
    product.supplierSku,
    product.supplier,
    product.connector,
    product.market,
    product.marketBadge,
    product.collections
      .map(collection => COLLECTIONS.find(item => item.id === collection)?.label ?? collection)
      .join(' '),
    product.specs.map(spec => `${spec.label} ${spec.value}`).join(' '),
  ].join(' ').toLowerCase()
  return tokens.every(token => haystack.includes(token))
}

const directCountCache = new Map<string, number>()

/** How many catalogue products match a keyword before generated matches kick in. */
export function directSearchCount(query: string): number {
  const key = query.trim().toLowerCase()
  if (!key) return 0
  const cached = directCountCache.get(key)
  if (cached !== undefined) return cached
  const filters: CatalogFilters = { query, collection: 'all', market: 'all', supplier: 'all', sort: 'trending' }
  let count = 0
  for (let index = 0; index < 2400; index += 1) {
    if (filterProduct(productByIndex(index), filters)) count += 1
  }
  directCountCache.set(key, count)
  return count
}

export function marginPercent(product: TrendProduct): number {
  return Math.round((product.marginPct / (1 + product.marginPct)) * 100)
}

export function sortProducts(list: TrendProduct[], sort: CatalogFilters['sort']): TrendProduct[] {
  const sorted = [...list]
  if (sort === 'margin') sorted.sort((a, b) => b.marginPct - a.marginPct)
  else if (sort === 'shipping') sorted.sort((a, b) => a.deliveryDays[0] - b.deliveryDays[0])
  else if (sort === 'cost') sorted.sort((a, b) => a.cost - b.cost)
  else sorted.sort((a, b) => b.orders - a.orders)
  return sorted
}

/**
 * Rebuilds the filtered feed for the current visible count, always keeping 50
 * ready. A keyword that matches too few catalogue titles is topped up with
 * deterministic generated matches, so search never shows an empty screen.
 */
export function feed(filters: CatalogFilters, visible: number): TrendProduct[] {
  const collected: TrendProduct[] = []
  const target = Math.max(visible * 4, 600)
  const searching = Boolean(filters.query.trim())
  const scanLimit = searching ? 2400 : 6000
  let index = 0
  while (collected.length < target && index < scanLimit) {
    const product = productByIndex(index)
    if (filterProduct(product, filters)) collected.push(product)
    index += 1
  }

  const direct = sortProducts(collected, filters.sort)
  if (!searching || direct.length >= visible) return direct.slice(0, visible)

  const query = filters.query.trim()
  const generated = Array.from({ length: Math.max(visible - direct.length, 60) }, (_, offset) => {
    const product = buildSearchProduct(query, offset)
    return {
      ...product,
      supplier: filters.supplier === 'all' ? product.supplier : filters.supplier,
      market: filters.market === 'all' ? product.market : filters.market,
    }
  }).filter(product => filterProduct(product, { ...filters, query: '' }))

  // Generated matches must obey the chosen sort too, or the tail of a search is unsorted.
  return sortProducts([...direct, ...generated], filters.sort).slice(0, visible)
}
