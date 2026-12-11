/**
 * Supplier warehouse lanes.
 *
 * Every catalogue product is backed by a small set of supplier warehouses. A
 * lane says which of those can reach the buyer's country and how many days the
 * route takes. Shipping cost is deliberately not part of a lane: the whole app
 * prices shipping once, with `estimateShipping` in pricing.ts.
 */

export type WarehouseCountry =
  | 'China' | 'USA' | 'UK' | 'Germany' | 'Poland' | 'India' | 'Australia'
  | 'Canada' | 'Brazil' | 'UAE' | 'Turkey' | 'South Korea' | 'Japan'

const EU = ['Germany', 'France', 'Spain', 'Italy', 'Poland', 'Netherlands', 'Ireland']

const SHIP_LANES: Record<WarehouseCountry, readonly string[]> = {
  China: [
    'United States', 'Canada', 'United Kingdom', ...EU, 'India', 'Australia', 'Brazil',
    'UAE', 'Turkey', 'Japan', 'South Korea', 'Mexico', 'Saudi Arabia', 'South Africa', 'Nigeria',
  ],
  USA: ['United States', 'Canada', 'Mexico'],
  UK: ['United Kingdom', 'Ireland', ...EU.slice(0, 5)],
  Germany: [...EU, 'United Kingdom'],
  Poland: [...EU, 'United Kingdom'],
  India: ['India', 'UAE', 'United Kingdom', 'United States'],
  Australia: ['Australia', 'New Zealand'],
  Canada: ['Canada', 'United States'],
  Brazil: ['Brazil'],
  UAE: ['UAE', 'Saudi Arabia', 'India'],
  Turkey: ['Turkey', ...EU],
  'South Korea': ['South Korea', 'Japan', 'United States'],
  Japan: ['Japan', 'South Korea'],
}

export const SHIP_FROM = Object.keys(SHIP_LANES) as WarehouseCountry[]
/** "Worldwide" means every destination, so any warehouse that has a lane counts. */
export const WORLDWIDE = 'Worldwide'
export const SHIP_TO = [WORLDWIDE, ...[...new Set(Object.values(SHIP_LANES).flat())].sort()]

/** Deterministic warehouse groups, one per product index. */
const WAREHOUSE_SETS: WarehouseCountry[][] = [
  ['China', 'USA', 'UK'],
  ['China', 'India'],
  ['China', 'Germany', 'Poland'],
  ['China', 'USA'],
  ['China', 'UAE', 'Turkey'],
  ['China', 'Australia', 'Canada'],
  ['China', 'Brazil', 'South Korea'],
  ['China', 'Japan'],
]

export function warehousesFor(product: { index: number }): WarehouseCountry[] {
  return WAREHOUSE_SETS[Math.abs(product.index) % WAREHOUSE_SETS.length]
}

function laneDays(from: WarehouseCountry, to: string): number {
  if (from === to) return 3
  if (from === 'USA' && to === 'United States') return 3
  if (from === 'UK' && to === 'United Kingdom') return 3
  if (from === 'China') return EU.includes(to) || to === 'United States' ? 9 : 12
  return 6
}

export type Lane = { from: WarehouseCountry; days: number }

/** Fastest warehouse that can ship this product to the destination country. */
export function bestLane(
  product: { index: number; warehouses?: WarehouseCountry[] },
  from: WarehouseCountry | 'Any',
  to: string,
): Lane | null {
  let best: Lane | null = null
  for (const warehouse of product.warehouses ?? warehousesFor(product)) {
    if (from !== 'Any' && warehouse !== from) continue
    if (to !== WORLDWIDE && !SHIP_LANES[warehouse].includes(to)) continue
    const days = laneDays(warehouse, to)
    if (!best || days < best.days) best = { from: warehouse, days }
  }
  return best
}
