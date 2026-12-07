import { appDefinition, type SupplierAppId } from './appsService'
import { apiFetch } from './apiClient'
import { apiService } from './apiService'
import { catalog, productFromSourced, type Product, type SafetyBadge } from './products'
import { productPhoto } from './productMedia'

/**
 * Client side of the multi-supplier sourcing tools.
 *
 * Live rows come from `/api/search-products` (one adapter per supplier). Every
 * search also matches the SafeDropship verified catalog so the page is never
 * blank — catalogue rows are labelled as such and are not presented as live
 * supplier results.
 */

export type SourcingSupplierId = SupplierAppId | 'all'

export const SOURCING_TABS: { id: SourcingSupplierId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'aliexpress', label: 'AliExpress' },
  { id: '1688', label: '1688' },
  { id: 'cj', label: 'CJ Dropshipping' },
  { id: 'alibaba', label: 'Alibaba' },
  { id: 'dsers', label: 'DSers' },
]

export type SourcedProduct = {
  id: string
  title: string
  image: string
  images: string[]
  supplier: string
  supplierLabel: string
  price: number
  shipping: number
  moq?: number
  rating?: number
  sold?: string
  variants: { label: string; price?: number }[]
  url: string
  /** true only for rows that came back from the supplier's own API. */
  live: boolean
  category?: string
  description?: string
}

export type SupplierStatus = {
  id: string
  label: string
  ok: boolean
  /** 'live' = the platform feed answered, 'catalog' = verified catalogue covers it. */
  mode: 'live' | 'catalog'
  message: string
  results: number
}

/** Which catalogue origins belong to each supplier tab. */
const HUB_TABS: Record<string, SourcingSupplierId[]> = {
  AliExpress: ['aliexpress'],
  '1688': ['1688'],
  Taobao: ['1688'],
  Tmall: ['1688'],
  'CJ Dropshipping': ['cj'],
  Alibaba: ['alibaba'],
  'Direct Factory': ['alibaba'],
  IndiaMART: ['alibaba'],
  DSers: ['dsers'],
  Gmarket: [],
  Coupang: [],
  Qoo10: [],
  Rakuten: [],
}

const tabMatches = (hub: string, tab: SourcingSupplierId) =>
  tab === 'all' || (HUB_TABS[hub] ?? []).includes(tab)

function fromCatalog(product: Product): SourcedProduct {
  return {
    id: `catalog-${product.id}`,
    title: product.name,
    image: productPhoto(product),
    images: [productPhoto(product), ...product.gallery.slice(1).map(shot => shot.src)],
    supplier: product.origin.hub,
    supplierLabel: product.origin.hub,
    price: product.cost,
    shipping: product.shipping,
    moq: 1,
    rating: product.supplierRating,
    sold: `${product.supplierOrders} orders`,
    variants: product.variants.map(variant => ({ label: variant.label })),
    url: '',
    live: false,
    category: product.category,
  }
}

/** The curated catalogue rows that match the keyword and tab. */
export function catalogMatches(query: string, tab: SourcingSupplierId, limit = 12): SourcedProduct[] {
  const needle = query.trim().toLowerCase()
  return catalog
    .filter(product => tabMatches(product.origin.hub, tab))
    .filter(product =>
      !needle
      || product.name.toLowerCase().includes(needle)
      || product.category.toLowerCase().includes(needle)
      || product.supplier.toLowerCase().includes(needle)
      || product.origin.hub.toLowerCase().includes(needle),
    )
    .slice(0, limit)
    .map(fromCatalog)
}

export type SourcingResponse = {
  results: SourcedProduct[]
  suppliers: SupplierStatus[]
  live: boolean
  error?: string
}

const targetSuppliers = (tab: SourcingSupplierId): SupplierAppId[] =>
  tab === 'all'
    ? ['aliexpress', '1688', 'cj', 'alibaba', 'dsers']
    : [tab as SupplierAppId]

function offlineStatuses(tab: SourcingSupplierId, error: string): SupplierStatus[] {
  return targetSuppliers(tab).map(id => ({
    id,
    label: appDefinition(id)?.name ?? id,
    ok: false,
    mode: 'catalog' as const,
    message: `${appDefinition(id)?.name ?? id}: ${error}`,
    results: 0,
  }))
}

export async function searchSourcing(
  query: string,
  tab: SourcingSupplierId,
  installedOnly = false,
): Promise<SourcingResponse> {
  const local = catalogMatches(query, tab)
  if (query.trim().length < 2) {
    return { results: local, suppliers: [], live: false }
  }

  try {
    const response = await apiFetch('/api/search-products', {
      method: 'POST',
      body: JSON.stringify({ q: query.trim(), supplier: tab, installedOnly }),
    })

    if (!response.ok) {
      const detail = (await response.json().catch(() => null)) as { error?: string } | null
      const error = detail?.error || `search responded ${response.status}`
      return { results: local, suppliers: offlineStatuses(tab, error), live: false, error }
    }

    const payload = (await response.json()) as {
      results?: SourcedProduct[]
      suppliers?: SupplierStatus[]
    }
    const live = (payload.results ?? []).filter(item => item.title)
    // Strict lowest-first ordering across every supplier, catalogue rows included.
    // Installed-only mode never pads the grid with suppliers the customer has not
    // installed, so the badges and sorting stay truthful.
    const landed = (item: SourcedProduct) => item.price + item.shipping
    /* A supplier that publishes no price (CJ, DHgate, Zendrop) is not free: those
       rows sort after every priced one, matching the deployed route. */
    const unpriced = (item: SourcedProduct) => (item.price > 0 ? 0 : 1)
    const cheapestFirst = (a: SourcedProduct, b: SourcedProduct) =>
      unpriced(a) - unpriced(b) || landed(a) - landed(b)
    const merged = installedOnly
      ? [...live].sort(cheapestFirst)
      : [...live, ...local].sort(cheapestFirst)
    const message = (payload as { message?: string }).message
    return {
      results: merged,
      suppliers: payload.suppliers ?? [],
      live: live.length > 0,
      error: merged.length === 0 ? message : undefined,
    }
  } catch {
    const error = 'live supplier feed offline in this preview — catalogue results below'
    return { results: local, suppliers: offlineStatuses(tab, error), live: false, error }
  }
}

/**
 * Imports a sourcing row into the signed-in account's product catalogue. The
 * workspace store mirrors it to `users/{uid}/products` on its next sync.
 */
export function saveSourcedProduct(item: SourcedProduct, badge: SafetyBadge = 'prep'): Product {
  const product = productFromSourced({
    title: item.title,
    supplierLabel: item.supplierLabel,
    hub: item.live ? item.supplierLabel : item.supplier,
    cost: item.price,
    shipping: item.shipping,
    image: item.image,
    images: item.images,
    variants: item.variants,
    url: item.url,
    category: item.category,
  })
  const withBadge: Product = { ...product, badge }
  apiService.products.create(withBadge)
  return withBadge
}

export type ImportResult =
  | { ok: true; product: SourcedProduct }
  | { ok: false; error: string }

export async function importFromUrl(url: string): Promise<ImportResult> {
  try {
    const response = await apiFetch('/api/import-url', {
      method: 'POST',
      body: JSON.stringify({ url }),
    })
    const payload = (await response.json().catch(() => null)) as
      | { ok?: boolean; product?: SourcedProduct; error?: string }
      | null
    if (!response.ok || !payload?.ok || !payload.product) {
      return { ok: false, error: payload?.error || `The import service answered ${response.status}.` }
    }
    return { ok: true, product: { ...payload.product, live: true } }
  } catch {
    return {
      ok: false,
      error: 'The import API could not be reached. It runs on the deployed Vercel site — connect the store manually meanwhile.',
    }
  }
}
