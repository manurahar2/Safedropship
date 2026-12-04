import { Fragment, useMemo, useState } from 'react'
import {
  TrendingUp, DollarSign, Package, Activity, Store, Download, Printer,
  AlertTriangle, BadgeCheck, ChevronDown, Globe, Sparkles, Layers,
} from 'lucide-react'
import { useStore } from '../data/useStore'
import { apiService } from '../data/apiService'
import {
  HORIZONS, buildAnalytics, money, usdCompact, num, analyticsCsv, downloadCsv, horizonLabel,
  type Analytics, type HorizonKey, type SeriesPoint, type ProductRow,
} from '../data/analytics'

const originTone = (hub: string) => {
  if (hub === '1688' || hub === 'Taobao' || hub === 'Tmall') return 'bg-maroon-700/20 text-maroon-300 border-maroon-600/40'
  if (hub === 'IndiaMART') return 'bg-amber-500/15 text-amber-300 border-amber-500/40'
  if (hub === 'Gmarket' || hub === 'Coupang' || hub === 'Qoo10' || hub === 'Rakuten') return 'bg-slateblue-600/25 text-slate-100 border-slateblue-500/40'
  return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
}

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })

function Head({ title, sub, right }: { title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-slate-400 mt-1 max-w-3xl">{sub}</p>
      </div>
      {right}
    </div>
  )
}

export default function AnalyticsSuite({ notify }: { notify: (message: string) => void }) {
  const { products, stores, orders } = useStore()
  const [horizon, setHorizon] = useState<HorizonKey>('1m')
  const [customStart, setCustomStart] = useState('2026-09-01')
  const [customEnd, setCustomEnd] = useState('2026-12-03')
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [generatedAt] = useState(() => new Date().toLocaleString())

  const customDays = useMemo(() => {
    const start = new Date(customStart).getTime()
    const end = new Date(customEnd).getTime()
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 30
    return Math.min(7300, Math.max(1, Math.round((end - start) / 86_400_000) + 1))
  }, [customStart, customEnd])

  const days = horizon === 'custom' ? customDays : HORIZONS.find(item => item.key === horizon)?.days ?? 30
  const analytics = useMemo(() => buildAnalytics(products, days, orders), [products, days, orders])
  const rangeLabel = horizon === 'custom' ? `${shortDate(customStart)} → ${shortDate(customEnd)}` : horizonLabel(horizon)
  const connectedStores = stores.filter(store => store.connected).map(store => store.name)

  const exportCsv = () => {
    downloadCsv(
      `safedropship-revenue-${horizon}-${new Date().toISOString().slice(0, 10)}.csv`,
      analyticsCsv(analytics, `${rangeLabel} · ${days} days`),
    )
    notify('CSV downloaded · accountant & tax ready')
  }

  const printReport = () => {
    document.body.classList.add('printing-report')
    window.print()
    window.setTimeout(() => document.body.classList.remove('printing-report'), 300)
  }

  const cloneToStores = (row: ProductRow) => {
    const added = apiService.products.cloneToStores(row.product.id, connectedStores)
    notify(
      added.length
        ? `${row.product.sku} cloned to ${added.length} store${added.length > 1 ? 's' : ''} · ${added.join(', ')}`
        : `${row.product.sku} is already live on every connected store`,
    )
  }

  return (
    <div className="space-y-5">
      <Head
        title="Revenue & Profit Analytics"
        sub="Every horizon from a single day to twenty years: gross revenue, true net profit after supplier, shipping, prep and marketplace fees, units sold and the full product-by-product marketplace matrix — computed from your own orders, starting at $0.00."
        right={
          <div className="flex flex-wrap gap-2">
            <button onClick={exportCsv} className="px-3 py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5 transition flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Tax / Accountant CSV
            </button>
            <button onClick={printReport} className="maroon-btn text-white px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5" /> Printable report
            </button>
          </div>
        }
      />

      {/* Horizon switcher */}
      <div className="glass-card rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          {HORIZONS.filter(item => item.key !== 'custom').map(item => (
            <button
              key={item.key}
              onClick={() => setHorizon(item.key)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition ${horizon === item.key
                ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50'
                : 'bg-navy-800 border-glassborder text-slate-300 hover:border-slate-500/50'}`}
            >
              <span className="hidden sm:inline">{item.label}</span>
              <span className="sm:hidden">{item.short}</span>
            </button>
          ))}
          <button
            onClick={() => setHorizon('custom')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold border transition ${horizon === 'custom'
              ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50'
              : 'bg-navy-800 border-glassborder text-slate-300 hover:border-slate-500/50'}`}
          >
            Custom range
          </button>
          {horizon === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" value={customStart} onChange={event => setCustomStart(event.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-navy-900/80 border border-glassborder text-[11px] text-white outline-none [color-scheme:dark]" />
              <span className="text-[11px] text-slate-500">to</span>
              <input type="date" value={customEnd} onChange={event => setCustomEnd(event.target.value)}
                className="px-2.5 py-1.5 rounded-lg bg-navy-900/80 border border-glassborder text-[11px] text-white outline-none [color-scheme:dark]" />
            </div>
          )}
          <span className="ml-auto text-[11px] text-slate-400">
            {rangeLabel} · {days.toLocaleString()} day{days > 1 ? 's' : ''} · 6 marketplaces · USD reporting
          </span>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Gross Revenue', value: usdCompact(analytics.gross),
            note: `${usdCompact(analytics.gross / Math.max(days, 1))} / day average`,
            icon: DollarSign, tone: 'text-slate-100',
          },
          {
            label: 'Net Profit', value: usdCompact(analytics.profit),
            note: `${analytics.marginPct.toFixed(1)}% net margin after all fees`,
            icon: TrendingUp, tone: 'text-emerald-400',
          },
          {
            label: 'Total Units Sold', value: num(analytics.units),
            note: `${num(analytics.units / Math.max(days, 1))} units / day`,
            icon: Package, tone: 'text-slateblue-500',
          },
          {
            label: 'Products Listed', value: String(analytics.listed),
            note: `${analytics.active} active · ${analytics.paused} paused`,
            icon: Layers, tone: 'text-maroon-500',
          },
        ].map(kpi => {
          const Icon = kpi.icon
          return (
            <div key={kpi.label} className="glass-card rounded-xl p-5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] uppercase tracking-wide text-slate-400">{kpi.label}</div>
                <Icon className={`w-4 h-4 ${kpi.tone}`} />
              </div>
              <div className={`text-2xl font-extrabold mt-2 ${kpi.tone}`}>{kpi.value}</div>
              <div className="text-xs text-slate-400 mt-1.5">{kpi.note}</div>
            </div>
          )
        })}
      </div>

      {analytics.orderCount === 0 && (
        <div className="glass-card rounded-xl p-4 flex items-start gap-3 border border-glassborder">
          <Package className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
          <div>
            <div className="text-sm font-semibold">No orders yet</div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Revenue, profit and units stay at zero until a real order exists. Connect a store in Apps &amp; Integrations (or wait for your Amazon SP-API sync) and this report fills in from your own data.
            </div>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        {/* Chart */}
        <div className="lg:col-span-2 glass-card rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="font-semibold flex items-center gap-2"><Activity className="w-4 h-4 text-maroon-500" /> Revenue vs Net Profit</div>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="flex items-center gap-1.5 text-slate-300"><span className="w-3 h-1 rounded bg-maroon-500" /> Gross revenue</span>
              <span className="flex items-center gap-1.5 text-slate-300"><span className="w-3 h-1 rounded bg-emerald-400" /> Net profit</span>
            </div>
          </div>
          <ProfitChart points={analytics.series} />
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[10px] text-slate-500">
            <span className="flex items-center gap-1.5"><Store className="w-3 h-3" /> {connectedStores.length} connected stores</span>
            <span className="flex items-center gap-1.5"><Globe className="w-3 h-3" /> FX-normalised to USD</span>
            <span className="flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-maroon-500" /> Built only from your stored orders</span>
          </div>
        </div>

        <Guardrail analytics={analytics} onClone={cloneToStores} />
      </div>

      {/* Product revenue table */}
      <div className="glass-card rounded-xl overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-3 border-b border-glassborder">
          <div className="font-semibold flex items-center gap-2"><Package className="w-4 h-4 text-maroon-500" /> Product-by-product revenue & marketplace matrix</div>
          <span className="text-[10px] text-slate-500">{analytics.rows.length} products · {rangeLabel}</span>
          <button
            onClick={() => analytics.best && cloneToStores(analytics.best)}
            className="ml-auto px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/15 transition flex items-center gap-1.5"
          >
            <BadgeCheck className="w-3.5 h-3.5" /> Clone winner to all stores
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[1050px]">
            <thead>
              <tr className="text-left text-slate-400 bg-navy-900/50 text-[11px] uppercase tracking-wide">
                <th className="p-4">Product</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Units sold</th>
                <th className="p-4 text-right">Revenue</th>
                <th className="p-4 text-right">Net profit</th>
                <th className="p-4 text-right">Margin</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {analytics.rows.map(row => {
                const expanded = openRow === row.product.id
                return (
                  <Fragment key={row.product.id}>
                    <tr className="border-t border-glassborder align-top">
                      <td className="p-4">
                        <div className="flex items-start gap-2">
                          <button onClick={() => setOpenRow(expanded ? null : row.product.id)} className="mt-0.5 text-slate-400 hover:text-white" aria-label={`Toggle ${row.product.name}`}>
                            <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                          </button>
                          <div className="min-w-0">
                            <div className="font-medium text-sm leading-snug max-w-[300px]">{row.product.name}</div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <span className={`px-2 py-0.5 rounded-full border text-[9px] font-bold ${originTone(row.product.origin.hub)}`}>
                                {row.product.origin.hub} {row.product.origin.country}
                              </span>
                              {row.product.translation && (
                                <span className="px-2 py-0.5 rounded-full border border-slateblue-500/40 bg-slateblue-600/20 text-[9px] font-bold text-slate-200">EN lock</span>
                              )}
                              <span className="text-[10px] text-slate-500">Listed {shortDate(row.product.listedAt)}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${row.product.active
                          ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                          : 'bg-slate-500/15 text-slate-300 border-slate-500/40'}`}>
                          {row.product.active ? 'Active' : 'Paused'}
                        </span>
                      </td>
                      <td className="p-4 text-right">{num(row.units)}</td>
                      <td className="p-4 text-right font-semibold">{usdCompact(row.revenue)}</td>
                      <td className={`p-4 text-right font-semibold ${row.profit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{usdCompact(row.profit)}</td>
                      <td className="p-4 text-right">
                        <span className={`text-xs font-bold ${row.flagged ? 'text-amber-400' : row.marginPct >= 25 ? 'text-emerald-400' : 'text-slate-300'}`}>
                          {row.marginPct.toFixed(1)}%
                        </span>
                        {row.flagged && <div className="text-[9px] text-amber-400/80">guardrail</div>}
                      </td>
                      <td className="p-4 text-right">
                        <button onClick={() => cloneToStores(row)} className="px-2.5 py-1.5 rounded-lg border border-glassborder text-[10px] font-semibold hover:bg-white/5 transition">
                          Clone to all
                        </button>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="border-t border-glassborder/50 bg-navy-950/40">
                        <td colSpan={7} className="p-4">
                          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">
                            {row.channels.map(channel => (
                              <div key={channel.marketplace} className="rounded-lg bg-navy-900/70 border border-glassborder p-3">
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="text-slate-400">{channel.marketplace}</span>
                                  <span className={channel.marginPct < 15 ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
                                    {channel.marginPct.toFixed(0)}% margin
                                  </span>
                                </div>
                                <div className="text-base font-extrabold mt-1">{money(channel.price, channel.currency)}</div>
                                <div className="text-[10px] text-slate-500 mt-0.5">
                                  {num(channel.units)} sold · {usdCompact(channel.revenueUsd)} revenue
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
                            <span>Sourcing origin: {row.product.origin.hub} · {row.product.origin.country}</span>
                            <span>·</span>
                            <span>SKU {row.product.sku}</span>
                            <span>·</span>
                            <span>Net / unit varies by marketplace after referral, payment, shipping and prep fees</span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable report */}
      <div className="report-printable">
        <div className="text-[10px] uppercase tracking-widest">SafeDropship · Revenue & Profit Report</div>
        <h1 className="text-2xl font-bold mt-1">Revenue & profit report — {rangeLabel}</h1>
        <p className="text-xs mt-1">
          {days.toLocaleString()} days · {analytics.listed} products · {analytics.active} active / {analytics.paused} paused · generated {generatedAt}
        </p>
        <div className="grid grid-cols-4 gap-4 mt-5 text-sm">
          <div><div className="text-[10px] uppercase">Gross revenue</div><div className="text-lg font-bold">{usdCompact(analytics.gross)}</div></div>
          <div><div className="text-[10px] uppercase">Net profit</div><div className="text-lg font-bold">{usdCompact(analytics.profit)}</div></div>
          <div><div className="text-[10px] uppercase">Units sold</div><div className="text-lg font-bold">{num(analytics.units)}</div></div>
          <div><div className="text-[10px] uppercase">Net margin</div><div className="text-lg font-bold">{analytics.marginPct.toFixed(1)}%</div></div>
        </div>
        <table className="w-full text-xs mt-6 border-collapse">
          <thead>
            <tr className="text-left border-b border-black/30">
              <th className="py-2 pr-3">Product</th><th className="py-2 pr-3">Origin</th><th className="py-2 pr-3">Listed</th>
              <th className="py-2 pr-3">Status</th><th className="py-2 pr-3 text-right">Units</th>
              <th className="py-2 pr-3 text-right">Revenue</th><th className="py-2 pr-3 text-right">Net profit</th>
              <th className="py-2 pr-3 text-right">Margin</th>
            </tr>
          </thead>
          <tbody>
            {analytics.rows.map(row => (
              <tr key={row.product.id} className="border-b border-black/10">
                <td className="py-1.5 pr-3">{row.product.name}</td>
                <td className="py-1.5 pr-3">{row.product.origin.hub} · {row.product.origin.country}</td>
                <td className="py-1.5 pr-3">{row.product.listedAt}</td>
                <td className="py-1.5 pr-3">{row.product.active ? 'Active' : 'Paused'}</td>
                <td className="py-1.5 pr-3 text-right">{num(row.units)}</td>
                <td className="py-1.5 pr-3 text-right">{usdCompact(row.revenue)}</td>
                <td className="py-1.5 pr-3 text-right">{usdCompact(row.profit)}</td>
                <td className="py-1.5 pr-3 text-right">{row.marginPct.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[10px] mt-4">Generated by SafeDropship · net profit includes supplier cost, shipping, prep warehousing and marketplace referral + payment fees.</p>
      </div>
    </div>
  )
}

function ProfitChart({ points }: { points: SeriesPoint[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const width = 760
  const height = 240
  const padX = 12
  const padY = 22
  const max = Math.max(...points.map(point => point.revenue), 1)
  const x = (index: number) => padX + (index * (width - padX * 2)) / Math.max(points.length - 1, 1)
  const y = (value: number) => height - padY - (value / max) * (height - padY * 2)
  const line = (key: 'revenue' | 'profit') =>
    points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(point[key]).toFixed(1)}`).join(' ')
  const area = `${line('revenue')} L${x(points.length - 1).toFixed(1)},${height - padY} L${x(0).toFixed(1)},${height - padY} Z`
  const active = hover ?? points.length - 1
  const point = points[active]

  return (
    <div>
      <div className="flex items-center justify-between text-[10px] mb-1">
        <span className="text-slate-500">{points.length} buckets · {point?.label}</span>
        <span className="text-slate-200 font-semibold">
          Revenue {usdCompact(point?.revenue ?? 0)} · Net {usdCompact(point?.profit ?? 0)}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9F1239" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#9F1239" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map(level => (
          <line key={level} x1={padX} x2={width - padX} y1={height - padY - level * (height - padY * 2)} y2={height - padY - level * (height - padY * 2)} stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
        ))}
        <path d={area} fill="url(#revenue-fill)" />
        <path d={line('revenue')} fill="none" stroke="#BE123C" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
        <path d={line('profit')} fill="none" stroke="#34D399" strokeWidth="2" strokeDasharray="0" strokeLinejoin="round" strokeLinecap="round" />
        {point && (
          <>
            <line x1={x(active)} x2={x(active)} y1={padY / 2} y2={height - padY} stroke="rgba(226,232,240,0.35)" strokeDasharray="3 3" />
            <circle cx={x(active)} cy={y(point.revenue)} r="3.5" fill="#fff" stroke="#BE123C" strokeWidth="2" />
            <circle cx={x(active)} cy={y(point.profit)} r="3.5" fill="#0F172A" stroke="#34D399" strokeWidth="2" />
          </>
        )}
        {points.map((_, index) => (
          <rect
            key={index}
            x={x(index) - (width / points.length) / 2}
            y={0}
            width={width / points.length}
            height={height}
            fill="transparent"
            onMouseEnter={() => setHover(index)}
          />
        ))}
      </svg>
      <div className="flex justify-between text-[9px] text-slate-500">
        <span>{points[0]?.label}</span>
        <span>{points[Math.floor(points.length / 2)]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  )
}

function Guardrail({ analytics, onClone }: { analytics: Analytics; onClone: (row: ProductRow) => void }) {
  return (
    <div className="glass-card rounded-xl p-5">
      <div className="font-semibold flex items-center gap-2 mb-1">
        <AlertTriangle className="w-4 h-4 text-amber-400" /> AI Margin & Loss Guardrail
      </div>
      <div className="text-[11px] text-slate-400 mb-4">Flags any listing or marketplace channel running under a 15% net margin.</div>

      {analytics.flagged.length === 0 ? (
        <div className="flex items-start gap-2 px-3 py-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300">
          <BadgeCheck className="w-4 h-4 shrink-0" />
          Every listing and channel clears the 15% margin floor at this horizon.
        </div>
      ) : (
        <div className="space-y-3">
          {analytics.flagged.map(row => {
            const weak = row.channels.filter(channel => channel.units > 0 && channel.marginPct < 15)
            return (
              <div key={row.product.id} className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30">
                <div className="text-xs font-semibold">{row.product.name}</div>
                <div className="text-[10px] text-amber-300/90 mt-1">
                  {weak.map(channel => `${channel.marketplace} ${money(channel.price, channel.currency)} · ${channel.marginPct.toFixed(1)}%`).join(' · ') || `${row.marginPct.toFixed(1)}% blended margin`}
                </div>
                <div className="text-[10px] text-slate-400 mt-1.5 leading-snug">
                  Raise the price, drop the prep route, or bundle it — each sale here earns under $1 net.
                </div>
                <button onClick={() => onClone(row)} className="mt-2 text-[10px] font-bold text-amber-200 underline">
                  Clone the winning price to other stores
                </button>
              </div>
            )
          })}
        </div>
      )}

      <div className="mt-4 pt-3 border-t border-glassborder space-y-2 text-[10px] text-slate-500">
        <div className="flex items-center gap-1.5"><TrendingUp className="w-3 h-3 text-emerald-400" /> Best performer: {analytics.best?.product.sku ?? '—'} · {usdCompact(analytics.best?.profit ?? 0)} net</div>
        <div className="flex items-center gap-1.5"><Store className="w-3 h-3 text-slate-400" /> {analytics.listed - analytics.active} paused listing{analytics.listed - analytics.active === 1 ? '' : 's'} excluded from new orders</div>
      </div>
    </div>
  )
}
