import { useMemo } from 'react'
import { CheckCircle2, Clock, Gauge, MapPin, MessageSquare, ShieldCheck, Star, Truck, Warehouse, Zap } from 'lucide-react'
import type { Product } from '../data/products'
import { countryOf, couriers, quote, usd } from '../data/marketplace'
import { dimensionsFor, gramsOf, supplierProfile } from '../data/productMedia'
import { RoutePill, ShipFromToBar } from './ShippingProvider'
import { useShipping } from './shippingContext'
import CourierChatDrawer from './CourierChatDrawer'
import { useState } from 'react'

export default function ProductShippingCard({ product, onPush, onAdd, added }: {
  product: Product
  onPush: () => void
  onAdd: () => void
  added: boolean
}) {
  const { from, to, openCalculator } = useShipping()
  const grams = gramsOf(product)
  const dims = dimensionsFor(product)
  const supplier = useMemo(() => supplierProfile(product), [product])

  const rows = useMemo(
    () =>
      couriers.map(courier =>
        quote({
          from,
          to,
          courierId: courier.id,
          grams,
          l: dims.l,
          w: dims.w,
          h: dims.h,
          declared: product.price,
        }),
      ),
    [from, to, grams, dims.l, dims.w, dims.h, product.price],
  )

  const cheapest = rows.reduce((best, row) => (row.total < best.total ? row : best), rows[0])
  const fastest = rows.reduce((best, row) => (row.courier.minDays < best.courier.minDays ? row : best), rows[0])
  const [chatCourier, setChatCourier] = useState<string | null>(null)

  return (
    <>
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="font-semibold flex items-center gap-2">
            <Truck className="w-4 h-4 text-maroon-500" /> Live route &amp; courier quote for this SKU
          </div>
          <RoutePill />
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-3">
          <MapPin className="w-3.5 h-3.5 text-slate-500" />
          {countryOf(from).flag} {countryOf(from).name} → {countryOf(to).flag} {countryOf(to).name}
          <span className="text-slate-600">·</span>
          {grams} g · {dims.l}×{dims.w}×{dims.h} cm
        </div>

        <ShipFromToBar compact />

        <div className="mt-3 overflow-hidden rounded-xl border border-glassborder">
          <div className="grid grid-cols-[1fr_auto_auto] gap-2 px-3 py-2 bg-navy-900/70 text-[9.5px] uppercase tracking-wide text-slate-500">
            <span>Courier</span><span className="text-right">Transit</span><span className="text-right w-16">Cost</span>
          </div>
          <div className="divide-y divide-glassborder/70">
            {rows.map(row => (
              <div key={row.courier.id} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 px-3 py-2 hover:bg-navy-800/60 transition items-center">
                <button onClick={() => openCalculator(row.courier.id)} className="text-left min-w-0">
                  <span className="block text-[11px] font-semibold text-slate-200 truncate">{row.courier.name}</span>
                  <span className="flex flex-wrap items-center gap-1 mt-0.5">
                    {row.courier.id === cheapest.courier.id && (
                      <span className="px-1 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-[8.5px] font-bold text-emerald-300">Best value</span>
                    )}
                    {row.courier.id === fastest.courier.id && (
                      <span className="px-1 py-0.5 rounded bg-slateblue-600/20 border border-slateblue-500/40 text-[8.5px] font-bold text-slate-200">Fastest</span>
                    )}
                    {row.courier.blind && (
                      <span className="px-1 py-0.5 rounded bg-maroon-700/25 border border-maroon-600/50 text-[8.5px] font-bold text-maroon-300">Blind-safe</span>
                    )}
                    <span className="text-[8.5px] text-slate-500 truncate">{row.courier.note}</span>
                  </span>
                </button>
                <span className="text-right text-[10.5px] font-semibold text-slate-300 whitespace-nowrap">{row.days}</span>
                <span className="text-right text-[11px] font-bold text-white w-16 whitespace-nowrap">{usd(row.total)}</span>
                <button
                  onClick={() => setChatCourier(row.courier.name)}
                  className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg border border-glassborder bg-navy-900/60 text-[9px] font-semibold text-slate-200 hover:border-maroon-600/60 transition"
                  title="Chat with courier desk"
                >
                  <MessageSquare className="w-3 h-3" /> Chat
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 grid sm:grid-cols-2 gap-2">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-900/60 border border-glassborder text-[10.5px] text-slate-300">
            <Clock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>{cheapest.courier.name.split(' ')[0]} arrives <strong className="text-white">{cheapest.eta}</strong></span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-900/60 border border-glassborder text-[10.5px] text-slate-300">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Fastest lane <strong className="text-white">{fastest.days}</strong> · {usd(fastest.total)}</span>
          </div>
        </div>
        <p className="text-[10px] text-slate-500 mt-2">
          Quotes use this SKU's chargeable weight and the live lane factor for {from}→{to}. Click any courier to recalculate by weight and dimensions.
        </p>
      </div>

      <div className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="font-semibold flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Supplier reliability
          </div>
          <span className="flex items-center gap-1 text-[10px] font-bold text-amber-400">
            <Star className="w-3 h-3 fill-amber-400" /> {supplier.rating} / 5
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative w-20 h-20 shrink-0">
            <svg viewBox="0 0 120 120" className="w-20 h-20 -rotate-90">
              <circle cx="60" cy="60" r="50" fill="none" stroke="#1e293b" strokeWidth="11" />
              <circle cx="60" cy="60" r="50" fill="none" stroke="#10B981" strokeWidth="11" strokeLinecap="round"
                strokeDasharray={`${(supplier.reliability / 100) * 314} 314`} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-extrabold leading-none">{supplier.reliability}</span>
              <span className="text-[8px] text-slate-400 uppercase tracking-wide mt-0.5">score</span>
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{supplier.name}</div>
            <div className="text-[10.5px] text-slate-400 mt-0.5">{supplier.warehouse} · {supplier.years} yrs audited</div>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {supplier.badges.map(badge => (
                <span key={badge} className="px-1.5 py-0.5 rounded border border-glassborder bg-navy-900/60 text-[8.5px] font-semibold text-slate-300">{badge}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4">
          {[
            { icon: Gauge, label: 'On-time dispatch', value: `${supplier.onTime}%` },
            { icon: Clock, label: 'Avg. reply', value: `${supplier.responseHours} h` },
            { icon: Warehouse, label: 'Dispute rate', value: `${supplier.disputeRate}%` },
          ].map(metric => (
            <div key={metric.label} className="bg-navy-900/60 rounded-lg p-2.5 border border-glassborder">
              <metric.icon className="w-3.5 h-3.5 text-slateblue-400" />
              <div className="text-[12px] font-bold mt-1">{metric.value}</div>
              <div className="text-[9px] text-slate-500 leading-tight">{metric.label}</div>
            </div>
          ))}
        </div>

        <div className="mt-3 text-[10.5px] text-slate-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          {supplier.orders} orders fulfilled · {product.origin.hub} verified account
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            onClick={onAdd}
            className={`py-2.5 rounded-lg text-[11.5px] font-bold border transition ${
              added
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400'
                : 'border-glassborder bg-navy-900/60 text-slate-200 hover:border-maroon-600/60'
            }`}
          >
            {added ? '✓ In Import List' : '1-Click Add to Import List'}
          </button>
          <button onClick={onPush} className="maroon-btn text-white py-2.5 rounded-lg text-[11.5px] font-bold">
            Push to Store
          </button>
        </div>
      </div>

      <CourierChatDrawer open={!!chatCourier} onClose={() => setChatCourier(null)} courier={chatCourier ?? 'Courier'} product={product} />
    </>
  )
}
