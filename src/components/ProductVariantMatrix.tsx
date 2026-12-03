import { useMemo, useState } from 'react'
import { Activity, AlertTriangle, Boxes, CheckCircle2, Palette, Plug, Ruler, Tag, Weight, Layers } from 'lucide-react'
import type { Product } from '../data/products'
import { productAxes, resolveVariant, type VariantPick } from '../data/productMedia'

const usd = (value: number) => `$${value.toFixed(2)}`

export default function ProductVariantMatrix({ product, variantId, onColorChange }: {
  product: Product
  variantId: string
  onColorChange: (id: string) => void
}) {
  const axes = useMemo(() => productAxes(product), [product])
  const defaults = useMemo<VariantPick>(() => {
    const initial: VariantPick = {}
    axes.forEach(axis => {
      initial[axis.key] = axis.key === 'color'
        ? (product.variants.find(variant => variant.id === variantId)?.id ?? axis.options[0].id)
        : axis.options[0].id
    })
    return initial
  }, [axes, product.variants, variantId])

  const [pick, setPick] = useState<VariantPick>(defaults)
  const [added, setAdded] = useState(false)

  const selection: VariantPick = { ...defaults, ...pick }
  const resolved = resolveVariant(product, selection, axes)

  const choose = (key: string, id: string) => {
    setPick(current => ({ ...current, [key]: id }))
    setAdded(false)
    if (key === 'color') onColorChange(id)
  }

  const iconFor = (key: string) =>
    key === 'color' ? Palette : key === 'size' ? Ruler : key === 'plug' ? Plug : Layers

  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="font-semibold flex items-center gap-2">
          <Activity className="w-4 h-4 text-maroon-500" /> Variant, colour, size &amp; live stock selector
        </div>
        <span className="flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> API sync · 15 min
        </span>
      </div>

      <div className="space-y-3">
        {axes.map(axis => {
          const Icon = iconFor(axis.key)
          return (
            <div key={axis.key}>
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-slate-500 mb-1.5">
                <Icon className="w-3 h-3" /> {axis.label}
                <span className="normal-case tracking-normal text-slate-400">· {axis.options.find(option => option.id === selection[axis.key])?.label}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {axis.options.map(option => {
                  const active = selection[axis.key] === option.id
                  return (
                    <button
                      key={option.id}
                      onClick={() => choose(axis.key, option.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                        active
                          ? 'border-maroon-600/70 bg-maroon-700/25 text-white'
                          : 'border-glassborder bg-navy-900/50 text-slate-300 hover:border-slate-500/60'
                      }`}
                    >
                      {axis.key === 'color' && (
                        <span className="w-3.5 h-3.5 rounded-full border border-white/40" style={{ background: option.hex }} />
                      )}
                      {option.label}
                      {option.delta > 0 && <span className="text-[9px] font-normal text-slate-400">+{usd(option.delta)}</span>}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4">
        {[
          { label: 'Supplier cost', value: usd(resolved.cost), tone: 'text-white' },
          { label: 'Recommended price', value: usd(resolved.price), tone: 'text-white' },
          { label: 'Net profit / unit', value: usd(resolved.net), tone: resolved.net > 0 ? 'text-emerald-400' : 'text-red-400' },
          { label: 'Net margin', value: `${resolved.marginPct.toFixed(1)}%`, tone: 'text-emerald-400' },
          { label: 'Exact weight', value: `${resolved.grams} g`, tone: 'text-white' },
          { label: 'Warehouse stock', value: `${resolved.stock} units`, tone: resolved.stock < 40 ? 'text-amber-400' : 'text-white' },
        ].map(metric => (
          <div key={metric.label} className="bg-navy-900/60 rounded-lg p-2.5 border border-glassborder">
            <div className="text-[9.5px] uppercase tracking-wide text-slate-500">{metric.label}</div>
            <div className={`text-sm font-bold mt-0.5 ${metric.tone}`}>{metric.value}</div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex items-center gap-2 text-[10.5px] text-slate-400">
        <Boxes className="w-3.5 h-3.5 text-slateblue-400" />
        Variant SKU <span className="font-mono text-slate-200">{resolved.sku}</span>
        <span className="text-slate-600">·</span>
        <Weight className="w-3 h-3" /> {resolved.label}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-navy-900/60 border border-glassborder">
        <div className="flex items-center gap-1.5 text-[10.5px] font-semibold">
          <Tag className="w-3.5 h-3.5 text-emerald-400" /> Verified warehouse stock
        </div>
        <div className="flex-1 max-w-[160px] h-1.5 rounded-full bg-navy-800 overflow-hidden">
          <div
            className={`h-full rounded-full ${resolved.stock < 40 ? 'bg-amber-500' : 'bg-emerald-500'}`}
            style={{ width: `${Math.min(100, (resolved.stock / 900) * 100)}%` }}
          />
        </div>
        <span className={`text-[10.5px] font-bold ${resolved.stock < 40 ? 'text-amber-400' : 'text-emerald-400'}`}>{resolved.stock} units</span>
      </div>

      {resolved.stock < 40 ? (
        <div className="mt-2 flex items-center gap-2 text-[10.5px] text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5" /> Zero-cancellation buffer pauses this variant under 5 units.
        </div>
      ) : (
        <div className="mt-2 flex items-center gap-2 text-[10.5px] text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5" /> Dispatch-ready at the {product.origin.country} hub · 24–48 h processing.
        </div>
      )}

      <button
        onClick={() => setAdded(true)}
        className={`mt-3 w-full py-2 rounded-lg text-[11px] font-semibold border transition ${
          added ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400' : 'border-glassborder bg-navy-900/60 text-slate-200 hover:border-maroon-600/60'
        }`}
      >
        {added ? `Added to Import List · ${resolved.label}` : `Add this variant to Import List · ${usd(resolved.cost)}`}
      </button>
    </div>
  )
}
