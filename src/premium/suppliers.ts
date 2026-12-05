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
