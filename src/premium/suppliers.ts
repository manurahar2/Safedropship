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
  { id: '1688', label: '1688', live: true, note: "Read live from 1688's English product search, with the unit price and minimum order on every listing." },
  { id: 'CJ Dropshipping', label: 'CJ Dropshipping', live: true, note: 'CJ asks for a seller login on its own search, so its products are found through the public search index — every row opens a real CJ product page.' },
  { id: 'Made-in-China', label: 'Made-in-China', live: true, note: 'Read live by the server proxy from Made-in-China search results.' },
  { id: 'DHgate', label: 'DHgate', live: true, note: 'DHgate answers automated reads with a CAPTCHA, so its products are found through the public search index — every row opens a real DHgate page.' },
  { id: 'Banggood', label: 'Banggood', live: true, note: 'Read live from Banggood search results.' },
  { id: 'LightInTheBox', label: 'LightInTheBox', live: true, note: 'Read live from LightInTheBox search results, with price and rating on every card.' },
  { id: 'Temu', label: 'Temu', live: true, note: 'Temu blocks automated reads, so its keyword pages are found through the public search index; when Temu has not published a single product page for the keyword, its own keyword page is listed as a collection.' },
  { id: 'Global Sources', label: 'Global Sources', live: true, note: 'Global Sources blocks automated reads, so its keyword and manufacturer pages are found through the public search index.' },
  { id: 'Spocket', label: 'Spocket', live: true, note: 'Spocket keeps its catalogue behind a login, so its products are found through the public search index and open on Spocket.' },
  { id: 'Zendrop', label: 'Zendrop', live: true, note: 'Zendrop keeps its catalogue behind a login, so its products are found through the public search index and open on Zendrop.' },
  { id: 'Deezer', label: 'Deezer', live: false, note: 'Deezer has no public keyword search this app can read, so its products are not listed here. Paste a Deezer product URL, or open the search on Deezer directly.' },
  { id: 'AutoDS', label: 'AutoDS', live: false, note: 'AutoDS needs a seller login for its catalogue, so its products are not listed here. Paste an AutoDS product URL, or open the search on AutoDS directly.' },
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
