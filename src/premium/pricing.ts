import { KEYS, useStored } from './store'

/**
 * Global auto-pricing engine.
 *
 * A single rule is stored once and every price rendered on the site is derived
 * from it, so changing the rule immediately reprices the catalogue, search
 * results, the import list and the product drawer without touching any product.
 */

export type PriceRow = { id: string; from: string; to: string; op: 'x' | '+'; value: string }

export type PricingRule = {
  mode: 'none' | 'basic' | 'advanced'
  /** Price base: supplier cost alone, or supplier cost plus shipping. */
  base: 'cost' | 'cost-shipping'
  op: 'x' | '+'
  value: string
  /** Two-digit cents ending, e.g. "99" -> $24.99, empty = natural cents. */
  cents: string
  compareOp: 'x' | '+'
  compareValue: string
  tiers: PriceRow[]
  /** Guaranteed commission / minimum profit lock. */
  lock: boolean
  minProfit: string
  minProfitPct: string
}

export const PRICING_KEY = `${KEYS.settings}.pricingRule`

export const DEFAULT_PRICING: PricingRule = {
  mode: 'none',
  base: 'cost',
  op: 'x',
  value: '2.5',
  cents: '99',
  compareOp: 'x',
  compareValue: '1.35',
  tiers: [
    { id: 'tier-1', from: '0', to: '10', op: 'x', value: '2.8' },
    { id: 'tier-2', from: '10', to: '30', op: 'x', value: '2.4' },
    { id: 'tier-3', from: '30', to: '', op: 'x', value: '2.1' },
  ],
  lock: true,
  minProfit: '8',
  minProfitPct: '25',
}

/** Marketplace referral + processing + platform commission, used by the lock. */
export const PLATFORM_FEE_RATE = 0.195

/**
 * A rule read from storage can be a partial object left by an older version, or
 * `null` from a workspace synced before any rule existed. Every field the engine
 * reads is filled from the default, so a rule is always a complete rule.
 */
export function asPricingRule(value: unknown): PricingRule {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return DEFAULT_PRICING
  const stored = value as Partial<PricingRule>
  return {
    ...DEFAULT_PRICING,
    ...stored,
    tiers: Array.isArray(stored.tiers) && stored.tiers.length > 0 ? stored.tiers : DEFAULT_PRICING.tiers,
  }
}

export function usePricingRule() {
  const [value, setValue] = useStored<PricingRule>(PRICING_KEY, DEFAULT_PRICING)
  return [asPricingRule(value), setValue] as const
}

const round2 = (value: number) => Math.round(value * 100) / 100
const toNumber = (value: string) => Number(value) || 0
const nonNegative = (value: string) => Math.max(0, toNumber(value))

export function estimateShipping(cost: number): number {
  return round2(1.6 + Math.max(0, cost) * 0.14)
}

const marginOf = (profit: number, price: number) => (price > 0 ? Math.round((profit / price) * 1000) / 10 : 0)

/** The guaranteed minimum profit, as a number the lock and the push gate both use. */
export function minProfitOf(rule: PricingRule): number {
  return nonNegative(rule.minProfit)
}

export type Listing = { price: number; shipping: number; profit: number; margin: number }

/**
 * Economics of one staged listing at the seller's own price — the price the
 * Import List shows and the one a push publishes.
 */
export function listingFor(product: { cost: number; retail: number; shippingCost?: number }): Listing {
  const cost = Math.max(0, product.cost)
  const price = Math.max(0, product.retail)
  /* A seller-entered supplier shipping cost wins over the lane estimate. */
  const shipping = product.shippingCost === undefined ? estimateShipping(cost) : Math.max(0, product.shippingCost)
  const profit = round2(price - cost - shipping)
  return { price, shipping, profit, margin: marginOf(profit, price) }
}

function baseFor(cost: number, rule: PricingRule): number {
  return rule.base === 'cost-shipping' ? cost + estimateShipping(cost) : cost
}

function applyOp(base: number, op: 'x' | '+', value: string): number {
  return op === 'x' ? base * toNumber(value) : base + toNumber(value)
}

/** The rule's cents ending as a number, or null when the seller chose natural cents. */
function centsDigits(cents: string): number | null {
  const digits = cents.replace(/\D/g, '').slice(0, 2)
  return digits ? Number(digits) : null
}

/** Snaps a price to the chosen cents ending: $23.41 -> $23.99. */
function applyCents(value: number, cents: string): number {
  const digits = centsDigits(cents)
  return digits === null ? round2(value) : round2(Math.floor(value) + digits / 100)
}

/** Rounds up to the chosen cents ending without dropping below `value`. */
function keepFloorCents(value: number, cents: string): number {
  const digits = centsDigits(cents)
  return digits === null ? Math.ceil(value * 100) / 100 : round2(Math.ceil(value - digits / 100) + digits / 100)
}

/** An empty range bound is open-ended, so `Number('') === 0` must not win. */
const bound = (value: string, fallback: number) => (value === '' ? fallback : Number(value))

/** The rule price before the lock, falling back to the supplier retail price. */
function rawPrice(cost: number, rule: PricingRule, retail: number): number {
  if (rule.mode === 'none') return retail

  let op = rule.op
  let value = rule.value
  if (rule.mode === 'advanced') {
    const tier = rule.tiers.find(row => row.value !== ''
      && cost >= bound(row.from, -Infinity)
      && cost <= bound(row.to, Infinity))
    if (!tier) return retail
    op = tier.op
    value = tier.value
  }

  const raw = applyOp(baseFor(cost, rule), op, value)
  return raw > 0 ? raw : retail
}

export type PricedProduct = { price: number; compareAt: number; profit: number; margin: number }

/**
 * Prices one product with the active rule and enforces the commission lock so
 * the seller never sells below the configured minimum net profit.
 */
export function applyPricing(
  product: { cost: number; retail: number },
  storedRule: PricingRule | null | undefined,
): PricedProduct {
  /* A missing rule must price like the default, never throw inside a render. */
  const rule = asPricingRule(storedRule)
  const cost = Math.max(0, product.cost)
  const retail = Math.max(0, product.retail)
  let price = rawPrice(cost, rule, retail)

  if (rule.mode !== 'none') price = applyCents(price, rule.cents)

  const shipping = estimateShipping(cost)

  if (rule.lock && rule.mode !== 'none') {
    const floorAbs = (cost + shipping + minProfitOf(rule)) / (1 - PLATFORM_FEE_RATE)
    const pctRate = PLATFORM_FEE_RATE + nonNegative(rule.minProfitPct) / 100
    const floor = Math.max(floorAbs, pctRate < 1 ? (cost + shipping) / (1 - pctRate) : 0)
    price = keepFloorCents(Math.max(price, floor), rule.cents)
  }

  const compareAmount = toNumber(rule.compareValue)
  const compareRaw = rule.compareOp === 'x' ? price * compareAmount : price + compareAmount
  const compareAt = rule.mode === 'none' || compareRaw <= price
    ? Math.max(price * 1.25, retail)
    : compareRaw

  const profit = round2(price - cost - shipping - price * PLATFORM_FEE_RATE)
  const margin = marginOf(profit, price)

  return { price: round2(price), compareAt: applyCents(compareAt, rule.cents || '99'), profit, margin }
}
