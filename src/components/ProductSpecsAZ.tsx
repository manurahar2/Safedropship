import { useMemo } from 'react'
import { BadgeCheck, BookOpen, ChevronRight, ListChecks, Package, ShieldCheck, Sparkles, Wrench } from 'lucide-react'
import type { Product } from '../data/products'
import { azSpecs, productAxes, productDescription, resolveVariant } from '../data/productMedia'

export default function ProductSpecsAZ({ product, variantId }: { product: Product; variantId: string }) {
  const axes = useMemo(() => productAxes(product), [product])
  const variant = useMemo(
    () => resolveVariant(product, { color: variantId }, axes),
    [product, variantId, axes],
  )
  const rows = useMemo(() => azSpecs(product, variant, axes), [product, variant, axes])
  const description = useMemo(() => productDescription(product), [product])

  return (
    <>
      <div className="glass-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="font-semibold flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-maroon-500" /> A–Z product specifications
          </div>
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/40 text-[9.5px] font-bold text-emerald-400">
            <Sparkles className="w-3 h-3" /> Auto-translated to English
          </span>
        </div>
        <div className="grid sm:grid-cols-2 gap-x-6">
          {rows.map(row => (
            <div key={row.label} className="flex items-start justify-between gap-3 text-[11px] border-b border-glassborder/60 py-2">
              <span className="text-slate-400 shrink-0">{row.label}</span>
              <span className={`text-right font-semibold ${row.tone === 'good' ? 'text-emerald-400' : row.tone === 'warn' ? 'text-amber-400' : 'text-slate-200'}`}>
                {row.value}
              </span>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-slate-500 mt-3 flex items-center gap-1.5">
          <ShieldCheck className="w-3 h-3 text-emerald-400" /> Spec sheet rebuilt from the supplier spreadsheet, then English-locked — no factory wording reaches the buyer.
        </p>
      </div>

      <div className="glass-card rounded-2xl p-5">
        <div className="font-semibold flex items-center gap-2 mb-3">
          <BookOpen className="w-4 h-4 text-maroon-500" /> Full product description
        </div>
        <p className="text-[12.5px] leading-relaxed text-slate-300">{description.intro}</p>

        <div className="mt-4">
          <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500 mb-2">Highlights</div>
          <ul className="space-y-2">
            {description.bullets.map((bullet, index) => (
              <li key={`${index}-${bullet.slice(0, 18)}`} className="flex gap-2 text-[12px] text-slate-200">
                <BadgeCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> {bullet}
              </li>
            ))}
          </ul>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mt-5">
          <div className="bg-navy-900/50 rounded-xl p-3.5 border border-glassborder">
            <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500 mb-2 flex items-center gap-1.5">
              <Wrench className="w-3 h-3" /> Usage instructions
            </div>
            <ol className="space-y-2">
              {description.usage.map((step, index) => (
                <li key={step} className="flex gap-2 text-[11.5px] text-slate-300">
                  <span className="w-4 h-4 rounded-full bg-maroon-700/30 border border-maroon-600/50 text-[9px] font-bold flex items-center justify-center shrink-0 mt-0.5">{index + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
          <div className="bg-navy-900/50 rounded-xl p-3.5 border border-glassborder">
            <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500 mb-2 flex items-center gap-1.5">
              <Package className="w-3 h-3" /> Package contents
            </div>
            <ul className="space-y-2">
              {description.contents.map(item => (
                <li key={item} className="flex gap-2 text-[11.5px] text-slate-300">
                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" /> {item}
                </li>
              ))}
            </ul>
            <div className="text-[10px] uppercase tracking-[0.16em] text-slate-500 mt-3 mb-2">Care guide</div>
            <ul className="space-y-1.5">
              {description.care.map(item => (
                <li key={item} className="flex gap-2 text-[11px] text-slate-400">
                  <span className="w-1 h-1 rounded-full bg-slate-500 mt-1.5 shrink-0" /> {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  )
}
