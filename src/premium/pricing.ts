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

export function usePricingRule() {
  return useStored<PricingRule>(PRICING_KEY, DEFAULT_PRICING)
}

export function estimateShipping(cost: number): number {
  return Math.round((1.6 + Math.max(0, cost) * 0.14) * 100) / 100
}

function baseFor(cost: number, rule: PricingRule): number {
  return rule.base === 'cost-shipping' ? cost + estimateShipping(cost) : cost
}

function applyCents(value: number, cents: string): number {
  const digits = cents.replace(/[^0-9]/g, '').slice(0, 2)
  if (!digits) return Math.round(value * 100) / 100
  const whole = Math.floor(value)
  return Math.round((whole + Number(digits) / 100) * 100) / 100
}

function rawPrice(cost: number, rule: PricingRule, fallback: number): number {
  if (rule.mode === 'none') return fallback
  if (rule.mode === 'advanced') {
    const tier = rule.tiers.find(row => {
      const from = row.from === '' ? -Infinity : Number(row.from)
      const to = row.to === '' ? Infinity : Number(row.to)
      return cost >= from && cost <= to && (row.value !== '' || row.op === '+')
    })
    if (!tier) return fallback
    const base = baseFor(cost, rule)
    const amount = Number(tier.value) || 0
    return tier.op === 'x' ? base * amount : base + amount
  }
  const base = baseFor(cost, rule)
  const amount = Number(rule.value) || 0
  const raw = rule.op === 'x' ? base * amount : base + amount
  return raw > 0 ? raw : fallback
}

export type PricedProduct = { price: number; compareAt: number; profit: number; margin: number }

/**
 * Prices one product with the active rule and enforces the commission lock so
 * the seller never sells below the configured minimum net profit.
 */
export function applyPricing(
  product: { cost: number; retail?: number },
  rule: PricingRule,
): PricedProduct {
  const cost = Math.max(0, product.cost)
  const fallback = product.retail ?? cost * 2.4
  let price = rawPrice(cost, rule, fallback)

  if (rule.mode !== 'none' && rule.cents) price = applyCents(price, rule.cents)

  const shipping = estimateShipping(cost)
  const minAbs = Math.max(0, Number(rule.minProfit) || 0)
  const minPct = Math.max(0, Number(rule.minProfitPct) || 0)

  if (rule.lock && rule.mode !== 'none') {
    const floorAbs = (cost + shipping + minAbs) / (1 - PLATFORM_FEE_RATE)
    const pctRate = PLATFORM_FEE_RATE + minPct / 100
    const floorPct = pctRate < 1 ? (cost + shipping) / (1 - pctRate) : floorAbs
    price = Math.max(price, floorAbs, floorPct)
    price = Math.ceil(price * 100) / 100
    if (rule.cents === '99' || rule.cents === '95' || rule.cents === '00') {
      // Keep the guaranteed floor while still honouring the chosen cents.
      const digits = Number(rule.cents) / 100
      price = Math.ceil(price - digits) + digits
      price = Math.round(price * 100) / 100
    }
  }

  const compareAmount = Number(rule.compareValue) || 0
  let compareAt = rule.compareOp === 'x' ? price * compareAmount : price + compareAmount
  if (rule.mode === 'none' || compareAt <= price) compareAt = Math.max(price * 1.25, fallback)
  compareAt = applyCents(compareAt, rule.cents || '99')

  const fees = price * PLATFORM_FEE_RATE
  const profit = Math.round((price - cost - shipping - fees) * 100) / 100
  const margin = price > 0 ? Math.round((profit / price) * 1000) / 10 : 0

  return { price: Math.round(price * 100) / 100, compareAt, profit, margin }
}
