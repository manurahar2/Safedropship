import type { SupplierId } from './catalog'

/**
 * Every supplier the sourcing search offers, and what it can actually do.
 *
 * `live` is true only where the app reads the site's own search results and has
 * verified the read. The others are listed with the exact reason their pages
 * cannot be read automatically — never with invented products.
 */
export type SourcingSupplier = {
  id: SupplierId
  label: string
  live: boolean
  /** Shown when a seller picks a supplier the app cannot read. */
  note: string
}

export const SOURCING_SUPPLIERS: SourcingSupplier[] = [
  { id: 'AliExpress', label: 'AliExpress', live: true, note: 'Read live from AliExpress keyword pages.' },
  { id: 'Alibaba', label: 'Alibaba', live: true, note: 'Read live from Alibaba search results.' },
  { id: '1688', label: '1688', live: false, note: '1688 renders its search results in the browser and hides them behind a seller login, so an automated read returns an empty page. Open 1688 and paste the product URL into search instead.' },
  { id: 'CJ Dropshipping', label: 'CJ Dropshipping', live: false, note: 'CJ Dropshipping has no public search page for resellers — product search needs a CJ account API key. Paste a CJ product URL into search to read that one listing.' },
  { id: 'Made-in-China', label: 'Made-in-China', live: true, note: 'Read live by the server proxy from Made-in-China search results.' },
  { id: 'DHgate', label: 'DHgate', live: false, note: 'DHgate answers automated reads with a Cloudflare CAPTCHA (HTTP 403), so no listing is shown. Paste a DHgate product URL into search to read that one page.' },
  { id: 'Banggood', label: 'Banggood', live: true, note: 'Read live from Banggood search results.' },
  { id: 'LightInTheBox', label: 'LightInTheBox', live: false, note: 'LightInTheBox builds its result grid in the browser, so an automated read returns only the page shell. Paste a product URL into search to read that listing.' },
  { id: 'Temu', label: 'Temu', live: false, note: 'Temu serves a security-verification page instead of search results, so it cannot be read automatically. Paste a Temu product URL into search instead.' },
  { id: 'Global Sources', label: 'Global Sources', live: false, note: 'Global Sources blocks server reads with HTTP 403, so no listing is shown. Open the site and paste a product URL into search.' },
  { id: 'Spocket', label: 'Spocket', live: false, note: 'Spocket is a login-only supplier catalogue with no public search page. Connect it from My Stores, or paste a Spocket product URL into search.' },
  { id: 'Zendrop', label: 'Zendrop', live: false, note: 'Zendrop is a login-only supplier catalogue with no public search page. Connect it from My Stores, or paste a Zendrop product URL into search.' },
]

/** Suppliers whose search results the app reads live today. */
export const LIVE_SOURCING_IDS = SOURCING_SUPPLIERS.filter(entry => entry.live).map(entry => entry.id)

/** Persisted supplier filter so a sidebar click survives the Open Orders mount. */
export const SUPPLIER_FILTER_KEY = 'safedropship.premium.supplierFilter'

/** Supplier order sources shared by the sidebar badges and the Open Orders view. */
export const SUPPLIER_SOURCES = ['AliExpress', '1688 Dropshipping', 'Temu', 'Alibaba', 'CJ Dropshipping', 'BigBuy', 'Unmapped'] as const
export type SupplierSource = typeof SUPPLIER_SOURCES[number]

/** Maps each order to a supplier badge and counts the live open orders. */
export function supplierCounts(orderList: { supplier: string }[]): Record<SupplierSource, number> {
  const counts = Object.fromEntries(SUPPLIER_SOURCES.map(name => [name, 0])) as Record<SupplierSource, number>
  for (const order of orderList) {
    const key = SUPPLIER_SOURCES.find(name => order.supplier.toLowerCase().includes(name.replace(' Dropshipping', '').toLowerCase()))
    counts[(key as SupplierSource) ?? 'Unmapped'] += 1
  }
  return counts
}
