import { netProfit, type CurrencyCode, type Product } from './products'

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

const growthRate = (product: Product) => 0.15 + (product.demand.score / 100) * 0.45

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
  return Array.from({ length: Math.min(years, 20) }, (_, index) => ({
    label: `Y${index + 1}`,
    days: days / Math.min(years, 20),
  }))
}

function scaleFor(product: Product, days: number) {
  if (days <= 30) return days / 30
  const years = Math.min(days / 365, 20)
  const averageLift = 1 + (growthRate(product) * years) / 2
  return (days / 30) * averageLift
}

export function productChannels(product: Product, days: number): ChannelRow[] {
  const scale = scaleFor(product, days)
  return product.channels.map(channel => {
    const priceUsd = toUsd(channel.price, channel.currency)
    const units = channel.units * scale
    const perUnit = netProfit(priceUsd, product.cost, product.shipping, product.badge !== 'safe')
    const revenueUsd = units * priceUsd
    const profitUsd = units * perUnit.net
    return {
      marketplace: channel.marketplace,
      currency: channel.currency,
      price: channel.price,
      units,
      revenueUsd,
      profitUsd,
      marginPct: revenueUsd > 0 ? (profitUsd / revenueUsd) * 100 : 0,
    }
  })
}

export function buildProductRow(product: Product, days: number): ProductRow {
  const channels = productChannels(product, days)
  const revenue = channels.reduce((sum, channel) => sum + channel.revenueUsd, 0)
  const profit = channels.reduce((sum, channel) => sum + channel.profitUsd, 0)
  const units = channels.reduce((sum, channel) => sum + channel.units, 0)
  const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0
  return {
    product,
    units,
    revenue,
    profit,
    marginPct,
    channels,
    flagged: channels.some(channel => channel.units > 0 && channel.marginPct < 15) || (marginPct < 15 && revenue > 0),
  }
}

export function buildAnalytics(products: Product[], days: number): Analytics {
  const safeDays = Math.max(1, Math.min(Math.round(days) || 1, 7300))
  const rows = products
    .map(product => buildProductRow(product, safeDays))
    .sort((a, b) => b.profit - a.profit)

  const gross = rows.reduce((sum, row) => sum + row.revenue, 0)
  const profit = rows.reduce((sum, row) => sum + row.profit, 0)
  const units = rows.reduce((sum, row) => sum + row.units, 0)

  const series = horizonBuckets(safeDays).map(bucket => {
    const revenue = products.reduce((sum, product) => {
      const scale = scaleFor(product, bucket.days)
      return sum + product.channels.reduce((inner, channel) => {
        const priceUsd = toUsd(channel.price, channel.currency)
        return inner + channel.units * scale * priceUsd
      }, 0)
    }, 0)
    const bucketProfit = products.reduce((sum, product) => {
      const scale = scaleFor(product, bucket.days)
      return sum + product.channels.reduce((inner, channel) => {
        const priceUsd = toUsd(channel.price, channel.currency)
        const perUnit = netProfit(priceUsd, product.cost, product.shipping, product.badge !== 'safe')
        return inner + channel.units * scale * perUnit.net
      }, 0)
    }, 0)
    return { label: bucket.label, revenue, profit: bucketProfit }
  })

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
