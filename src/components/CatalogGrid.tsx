import { useMemo, useState } from 'react'
import { ArrowRight, ChevronDown, Flame, Globe, Play, ShieldCheck, ShoppingBag, X } from 'lucide-react'
import { categories, type ShowcaseProduct } from '../data/marketplace'
import { photoFor } from '../data/productMedia'
import { categoryIcons } from './categoryIcons'

const PAGE = 50

const badgeTone: Record<string, string> = {
  safe: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  prep: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  risk: 'bg-red-500/15 text-red-300 border-red-500/40',
}
const badgeText: Record<string, string> = { safe: 'Blind-safe', prep: 'Repack', risk: 'Policy risk' }

export default function CatalogGrid({ items, onOpen, activeCategory, onClearCategory, emptyHint }: {
  items: ShowcaseProduct[]
  onOpen: (id: string) => void
  activeCategory?: string | null
  onClearCategory?: () => void
  emptyHint?: string
}) {
  const [visible, setVisible] = useState(PAGE)
  const signature = `${items.length}:${items[0]?.id ?? ''}`
  const [loadedSignature, setLoadedSignature] = useState(signature)
  if (loadedSignature !== signature) {
    // A new filter/category resets the incremental list back to the first page.
    setLoadedSignature(signature)
    setVisible(PAGE)
  }

  const shown = useMemo(() => items.slice(0, visible), [items, visible])
  const categoryName = activeCategory ? categories.find(c => c.slug === activeCategory)?.name : null

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-maroon-500" />
            {categoryName ? `${categoryName} · Global Catalog` : 'Global Dropship & B2B Catalog'}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {items.length} verified products across 14 categories and 5 sourcing regions · every card opens the native A–Z product page
          </p>
        </div>
        {categoryName && onClearCategory && (
          <button onClick={onClearCategory} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-maroon-600/50 bg-maroon-700/20 text-xs font-semibold text-maroon-500 hover:bg-maroon-700/30">
            <X className="w-3.5 h-3.5" /> Clear “{categoryName}”
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="glass-card rounded-xl p-10 text-center text-sm text-slate-400">
          {emptyHint ?? 'No products match this filter yet — try another category.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
          {shown.map(product => {
            const Icon = categoryIcons[product.categorySlug]
            const photo = photoFor(product.category, product.id)
            return (
              <button
                key={product.id}
                onClick={() => onOpen(product.id)}
                aria-label={`Open full A–Z details for ${product.name}`}
                className="group text-left glass-card rounded-xl overflow-hidden border border-glassborder hover:border-maroon-600/60 hover:-translate-y-0.5 transition shadow-lg shadow-navy-950/40 flex flex-col"
              >
                <div className="relative h-32 sm:h-36 bg-navy-900 overflow-hidden">
                  <img
                    src={photo}
                    alt={`${product.name} — supplier product photo`}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500 group-hover:opacity-0"
                  />
                  <img
                    src={photo}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    className="product-angle absolute inset-0 w-full h-full object-cover"
                  />
                  {Icon && <Icon className="absolute right-3 bottom-8 w-14 h-14 text-white/10 pointer-events-none" strokeWidth={1.2} />}
                  <div className="absolute top-2 left-2 flex items-center gap-1 px-1.5 py-0.5 rounded bg-navy-950/75 text-[10px] font-semibold text-slate-200">
                    {product.flag} {product.hub}
                  </div>
                  <div className="absolute top-2 right-2 flex items-center gap-1 px-1.5 py-0.5 rounded bg-navy-950/75 text-[10px] font-bold text-emerald-300">
                    <Flame className="w-3 h-3" /> {product.score}
                  </div>
                  <div className="absolute bottom-2 left-2 right-2 flex items-end justify-between">
                    <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold bg-navy-950/70 ${badgeTone[product.badge]}`}>{badgeText[product.badge]}</span>
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-navy-950/80 border border-glassborder text-[9px] font-bold text-white">
                      <Play className="w-2.5 h-2.5 fill-white" /> Video
                    </span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-navy-950/70 to-transparent pointer-events-none" />
                </div>
                <div className="p-2.5 flex flex-col flex-1">
                  <div className="text-[12.5px] font-semibold leading-snug line-clamp-2 min-h-[2.4em] group-hover:text-maroon-500 transition">{product.name}</div>
                  <div className="text-[10.5px] text-slate-400 mt-1 truncate">{product.country} · {product.sub}</div>
                  <div className="mt-2 flex items-end justify-between">
                    <div>
                      <div className="text-sm font-extrabold text-white">${product.price.toFixed(2)}</div>
                      <div className="text-[10px] text-slate-500">★ {product.rating.toFixed(1)} · verified supplier</div>
                    </div>
                    <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-300 group-hover:text-white">
                      View <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1 text-[9.5px] text-slate-500">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" /> Cost ${product.cost.toFixed(2)} · {(product.price / product.cost).toFixed(1)}× markup
                  </div>
                  <span className="mt-2 w-full py-1.5 rounded-lg border border-glassborder bg-navy-900/60 text-[10px] font-bold text-slate-200 text-center group-hover:border-maroon-600/70 group-hover:bg-maroon-700/25 group-hover:text-white transition">
                    View Full Details (A–Z)
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}

      <div className="mt-5">
        <div className="h-1 rounded-full bg-navy-800 overflow-hidden mb-3">
          <div className="h-full bg-gradient-to-r from-maroon-700 to-slateblue-500 transition-all" style={{ width: `${(shown.length / Math.max(items.length, 1)) * 100}%` }} />
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <Globe className="w-4 h-4 text-slateblue-500" />
            Showing {shown.length} of {items.length} products · one continuous page, no page numbers
          </div>
          <button
            onClick={() => setVisible(current => current + PAGE)}
            disabled={shown.length >= items.length}
            className={`w-full sm:w-auto px-6 py-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${
              shown.length >= items.length
                ? 'border border-glassborder text-slate-500 cursor-default'
                : 'maroon-btn text-white'
            }`}
          >
            {shown.length >= items.length ? (
              <>All {items.length} products loaded</>
            ) : (
              <>
                View More (+{Math.min(PAGE, items.length - shown.length)} Products) — Showing {shown.length} of {items.length}
                <ChevronDown className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
