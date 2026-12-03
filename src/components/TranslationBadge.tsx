import { useState } from 'react'
import { Globe, ChevronDown, Lock } from 'lucide-react'
import { langLabel, langNative, type Product } from '../data/products'

export default function TranslationBadge({ product }: { product: Product }) {
  const [open, setOpen] = useState(false)
  const translation = product.translation
  if (!translation) return null

  return (
    <div className="glass-card rounded-xl overflow-hidden">
      <button onClick={() => setOpen(!open)} className="w-full flex flex-wrap items-center gap-2 px-3 py-2.5 text-left">
        <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
        <span className="text-[11px] font-semibold text-slate-100">
          Auto-Translated from {langLabel[translation.lang]} ({langNative[translation.lang]}) → English
        </span>
        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-[9px] font-bold text-emerald-400">
          SafeDropship English Lock Active
        </span>
        <span className="ml-auto text-[10px] text-slate-400 flex items-center gap-1">
          {open ? 'Hide original source' : 'Inspect original source'}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>

      {open && (
        <div className="border-t border-glassborder bg-navy-950/60 px-3 py-3 space-y-2.5">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="bg-navy-900/60 rounded-lg p-2.5 border border-glassborder">
              <div className="text-[9px] uppercase tracking-wide text-slate-500">Original title · {langNative[translation.lang]}</div>
              <div className="text-xs text-slate-200 mt-1 leading-relaxed" lang={translation.lang}>
                {translation.originalTitle}
              </div>
            </div>
            <div className="bg-navy-900/60 rounded-lg p-2.5 border border-emerald-500/30">
              <div className="text-[9px] uppercase tracking-wide text-emerald-400/80">English title · live on your store</div>
              <div className="text-xs text-slate-100 mt-1 leading-relaxed">{product.name}</div>
            </div>
          </div>
          <div>
            <div className="text-[9px] uppercase tracking-wide text-slate-500">Original description</div>
            <p className="text-[11px] text-slate-300 mt-1 leading-relaxed" lang={translation.lang}>{translation.originalDescription}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {translation.originalVariants.map(variant => (
              <span key={variant} className="px-2 py-0.5 rounded border border-glassborder text-[10px] text-slate-300" lang={translation.lang}>
                {variant}
              </span>
            ))}
          </div>
          <div className="text-[10px] text-slate-500 flex items-center gap-1.5 pt-0.5">
            <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
            {translation.engine} · original source text is never published to a marketplace.
          </div>
        </div>
      )}
    </div>
  )
}
