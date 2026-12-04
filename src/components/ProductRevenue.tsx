import { useMemo, useState } from 'react'
import { TrendingUp, Package, DollarSign, Store, AlertTriangle } from 'lucide-react'
import { HORIZONS, buildAnalytics, money, num, usdCompact, type HorizonKey } from '../data/analytics'
import type { Product } from '../data/products'
import { useStore } from '../data/useStore'

export default function ProductRevenue({ product }: { product: Product }) {
  const { orders } = useStore()
  const [horizon, setHorizon] = useState<HorizonKey>('1m')
  const days = HORIZONS.find(item => item.key === horizon)?.days ?? 30
  const analytics = useMemo(() => buildAnalytics([product], days, orders), [product, days, orders])
  const row = analytics.rows[0]
  const peak = Math.max(...analytics.series.map(point => point.revenue), 1)

  return (
    <section className="glass-card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <div className="font-semibold flex items-center gap-2"><TrendingUp className="w-4 h-4 text-maroon-500" /> Product revenue & marketplace matrix</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{product.sku} · listed {product.listedAt} · {product.channels.length} marketplaces</div>
        </div>
        <div className="flex flex-wrap gap-1">
          {HORIZONS.filter(item => item.key !== 'custom').map(item => (
            <button
              key={item.key}
              onClick={() => setHorizon(item.key)}
              className={`px-2.5 py-1.5 rounded-lg text-[10px] font-semibold border transition ${horizon === item.key
                ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50'
                : 'bg-navy-800 border-glassborder text-slate-300 hover:border-slate-500/50'}`}
            >
              {item.short}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Gross revenue', value: usdCompact(row.revenue), icon: DollarSign, tone: 'text-slate-100' },
          { label: 'Net profit', value: usdCompact(row.profit), icon: TrendingUp, tone: row.profit >= 0 ? 'text-emerald-400' : 'text-red-400' },
          { label: 'Units sold', value: num(row.units), icon: Package, tone: 'text-slateblue-500' },
          { label: 'Net margin', value: `${row.marginPct.toFixed(1)}%`, icon: Store, tone: row.flagged ? 'text-amber-400' : 'text-emerald-400' },
        ].map(kpi => {
          const Icon = kpi.icon
          return (
            <div key={kpi.label} className="bg-navy-900/60 rounded-lg p-3 border border-glassborder">
              <div className="flex items-center justify-between text-[9px] uppercase tracking-wide text-slate-500">
                {kpi.label}<Icon className={`w-3 h-3 ${kpi.tone}`} />
              </div>
              <div className={`text-lg font-extrabold mt-1 ${kpi.tone}`}>{kpi.value}</div>
            </div>
          )
        })}
      </div>

      <div className="mt-4">
        <div className="flex items-end gap-1 h-24">
          {analytics.series.map((point, index) => (
            <div key={`${point.label}-${index}`} className="flex-1 flex flex-col items-center gap-1" title={`${point.label} · ${usdCompact(point.revenue)} revenue`}>
              <div className="w-full rounded-t bg-gradient-to-t from-maroon-700 to-maroon-500" style={{ height: `${Math.max(4, (point.revenue / peak) * 100)}%` }} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[9px] text-slate-500 mt-1">
          <span>{analytics.series[0]?.label}</span>
          <span>{analytics.series[Math.floor(analytics.series.length / 2)]?.label}</span>
          <span>{analytics.series[analytics.series.length - 1]?.label}</span>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-xs min-w-[560px]">
          <thead>
            <tr className="text-left text-slate-400 text-[10px] uppercase tracking-wide">
              <th className="py-2 pr-3">Marketplace</th>
              <th className="py-2 pr-3">Selling price</th>
              <th className="py-2 pr-3 text-right">Units sold</th>
              <th className="py-2 pr-3 text-right">Revenue</th>
              <th className="py-2 text-right">Margin</th>
            </tr>
          </thead>
          <tbody>
            {row.channels.map(channel => (
              <tr key={channel.marketplace} className="border-t border-glassborder">
                <td className="py-2 pr-3 font-medium">{channel.marketplace}</td>
                <td className="py-2 pr-3">{money(channel.price, channel.currency)}</td>
                <td className="py-2 pr-3 text-right">{num(channel.units)}</td>
                <td className="py-2 pr-3 text-right">{usdCompact(channel.revenueUsd)}</td>
                <td className={`py-2 text-right font-semibold ${channel.marginPct < 15 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {channel.marginPct.toFixed(0)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {row.flagged && (
        <div className="mt-3 flex items-start gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Margin guardrail: at least one marketplace channel is under 15% net margin. Raise the price or route it through direct blind-shipping.
        </div>
      )}
    </section>
  )
}
