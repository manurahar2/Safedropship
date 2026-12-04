import { netProfit, type CurrencyCode, type Product } from './products'
import type { Order } from './apiService'

/**
 * Revenue reporting.
 *
 * Every number on the analytics screens is computed from the orders actually
 * stored under `users/{uid}/orders` (or synced from a connected marketplace) —
 * there is no modelled or sample sales data. A new account therefore reports
 * $0.00, 0 units and a flat chart until its first real order exists.
 */

/** Currency conversion table used to roll marketplace prices into USD reporting. */
const FX: Record<CurrencyCode, number> = { USD: 1, GBP: 1.27, EUR: 1.08, INR: 0.012 }

export const toUsd = (amount: number, currency: CurrencyCode) => amount * FX[currency]

export function money(amount: number, currency: CurrencyCode) {
  if (currency === 'INR') return `₹${Math.round(amount).toLocaleString('en-IN')}`
  const symbol = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$'
  return `${symbol}${amount.toFixed(2)}`
}

export const usdCompact = (value: number) => {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`
  if (abs >= 10_000) return `$${(value / 1_000).toFixed(1)}k`
  return `$${value.toFixed(2)}`
}

export const num = (value: number) => Math.round(value).toLocaleString('en-US')

export type HorizonKey = '1d' | '7d' | '1m' | '1y' | '5y' | '10y' | '20y' | 'custom'

export const HORIZONS: { key: HorizonKey; label: string; short: string; days: number }[] = [
  { key: '1d', label: 'Today (1 Day)', short: 'Today', days: 1 },
  { key: '7d', label: '7 Days', short: '7D', days: 7 },
  { key: '1m', label: '1 Month', short: '1M', days: 30 },
  { key: '1y', label: '1 Year', short: '1Y', days: 365 },
  { key: '5y', label: '5 Years', short: '5Y', days: 1825 },
  { key: '10y', label: '10 Years', short: '10Y', days: 3650 },
  { key: '20y', label: '20 Years', short: '20Y', days: 7300 },
  { key: 'custom', label: 'Custom range', short: 'Custom', days: 30 },
]

export const horizonLabel = (key: HorizonKey) => HORIZONS.find(h => h.key === key)?.label ?? 'Custom range'

export type ChannelRow = {
  marketplace: string
  currency: CurrencyCode
  price: number
  units: number
  revenueUsd: number
  profitUsd: number
  marginPct: number
}

export type ProductRow = {
  product: Product
  units: number
  revenue: number
  profit: number
  marginPct: number
  channels: ChannelRow[]
  flagged: boolean
}

export type SeriesPoint = { label: string; revenue: number; profit: number }

export type Analytics = {
  days: number
  gross: number
  profit: number
  units: number
  marginPct: number
  listed: number
  active: number
  paused: number
  rows: ProductRow[]
  series: SeriesPoint[]
  flagged: ProductRow[]
  best: ProductRow | null
  orderCount: number
}

type Bucket = { label: string; days: number }

export function horizonBuckets(days: number): Bucket[] {
  if (days <= 1) {
    return Array.from({ length: 24 }, (_, hour) => ({
      label: `${String(hour).padStart(2, '0')}:00`,
      days: 1 / 24,
    }))
  }
  if (days <= 31) {
    return Array.from({ length: days }, (_, index) => ({
      label: `Day ${index + 1}`,
      days: 1,
    }))
  }
  if (days <= 400) {
    return Array.from({ length: 12 }, (_, index) => ({
      label: new Date(2026, index, 1).toLocaleDateString('en-US', { month: 'short' }),
      days: days / 12,
    }))
  }
  const years = Math.max(2, Math.round(days / 365))
  const count = Math.min(years, 20)
  return Array.from({ length: count }, (_, index) => ({
    label: `Y${index + 1}`,
    days: days / count,
  }))
}

/** Products and order lines name the same SKU slightly differently. */
const nameKey = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' ')

const round2 = (value: number) => Math.round(value * 100) / 100

/** Net profit of one real order once supplier, shipping, prep and fees are paid. */
function orderProfit(order: Order, product: Product) {
  const unitPrice = order.qty > 0 ? order.total / order.qty : order.total
  return netProfit(unitPrice, product.cost, product.shipping, product.badge !== 'safe').net * Math.max(order.qty, 1)
}

export function buildAnalytics(products: Product[], days: number, orders: Order[] = [], now = Date.now()): Analytics {
  const safeDays = Math.max(1, Math.min(Math.round(days) || 1, 7300))
  const windowMs = safeDays * 86_400_000
  const start = now - windowMs

  const inWindow = orders.filter(order => {
    if (!order.createdAt) return true
    const at = new Date(order.createdAt).getTime()
    return Number.isFinite(at) ? at >= start && at <= now : true
  })

  const rows = products
    .map(product => {
      const matched = inWindow.filter(order => nameKey(order.product) === nameKey(product.name))
      const units = matched.reduce((sum, order) => sum + Math.max(order.qty, 0), 0)
      const revenue = matched.reduce((sum, order) => sum + (Number.isFinite(order.total) ? order.total : 0), 0)
      const profit = matched.reduce((sum, order) => sum + orderProfit(order, product), 0)

      const byStore = new Map<string, { units: number; revenue: number; profit: number }>()
      for (const order of matched) {
        const key = order.store || 'Direct'
        const current = byStore.get(key) ?? { units: 0, revenue: 0, profit: 0 }
        current.units += Math.max(order.qty, 0)
        current.revenue += Number.isFinite(order.total) ? order.total : 0
        current.profit += orderProfit(order, product)
        byStore.set(key, current)
      }

      const channels: ChannelRow[] = [...byStore.entries()].map(([marketplace, totals]) => ({
        marketplace,
        currency: 'USD' as CurrencyCode,
        price: totals.units > 0 ? round2(totals.revenue / totals.units) : 0,
        units: totals.units,
        revenueUsd: round2(totals.revenue),
        profitUsd: round2(totals.profit),
        marginPct: totals.revenue > 0 ? (totals.profit / totals.revenue) * 100 : 0,
      }))

      const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0
      return {
        product,
        units,
        revenue: round2(revenue),
        profit: round2(profit),
        marginPct,
        channels,
        flagged: revenue > 0 && (marginPct < 15 || channels.some(channel => channel.units > 0 && channel.marginPct < 15)),
      } satisfies ProductRow
    })
    .sort((a, b) => b.profit - a.profit)

  const gross = round2(rows.reduce((sum, row) => sum + row.revenue, 0))
  const profit = round2(rows.reduce((sum, row) => sum + row.profit, 0))
  const units = rows.reduce((sum, row) => sum + row.units, 0)

  const buckets = horizonBuckets(safeDays)
  const series: SeriesPoint[] = buckets.map(bucket => ({ label: bucket.label, revenue: 0, profit: 0 }))
  for (const order of inWindow) {
    const product = products.find(item => nameKey(item.name) === nameKey(order.product))
    if (!product) continue
    const at = order.createdAt ? new Date(order.createdAt).getTime() : now
    const elapsed = Number.isFinite(at) ? Math.max(0, Math.min(now - start, at - start)) : windowMs
    const index = Math.min(buckets.length - 1, Math.floor((elapsed / windowMs) * buckets.length))
    series[index].revenue = round2(series[index].revenue + (Number.isFinite(order.total) ? order.total : 0))
    series[index].profit = round2(series[index].profit + orderProfit(order, product))
  }

  return {
    days: safeDays,
    gross,
    profit,
    units,
    marginPct: gross > 0 ? (profit / gross) * 100 : 0,
    listed: products.length,
    active: products.filter(product => product.active).length,
    paused: products.filter(product => !product.active).length,
    rows,
    series,
    flagged: rows.filter(row => row.flagged && row.revenue > 0),
    best: rows.find(row => row.profit > 0) ?? null,
    orderCount: inWindow.length,
  }
}

export function channelSummary(row: ProductRow) {
  return row.channels
    .map(channel => `${channel.marketplace}: ${money(channel.price, channel.currency)} (${num(channel.units)} sold)`)
    .join(' | ')
}

export function analyticsCsv(analytics: Analytics, rangeLabel: string) {
  const header = [
    'Product', 'SKU', 'Sourcing origin', 'Date listed', 'Status',
    'Units sold', 'Gross revenue (USD)', 'Net profit (USD)', 'Margin %', 'Marketplace matrix',
  ]
  const lines = analytics.rows.map(row => [
    row.product.name,
    row.product.sku,
    `${row.product.origin.hub} · ${row.product.origin.country}`,
    row.product.listedAt,
    row.product.active ? 'Active' : 'Paused',
    num(row.units),
    row.revenue.toFixed(2),
    row.profit.toFixed(2),
    row.marginPct.toFixed(1),
    channelSummary(row),
  ])
  const totals = ['TOTAL', '', '', '', '', num(analytics.units), analytics.gross.toFixed(2), analytics.profit.toFixed(2), analytics.marginPct.toFixed(1), `${analytics.listed} products · ${analytics.active} active / ${analytics.paused} paused`]
  const quote = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`
  return [
    `SafeDropship revenue report,${quote(rangeLabel)},${new Date().toISOString()}`,
    header.map(quote).join(','),
    ...lines.map(line => line.map(quote).join(',')),
    totals.map(quote).join(','),
  ].join('\r\n')
}

export function downloadCsv(filename: string, contents: string) {
  const blob = new Blob([contents], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
