import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowUpRight, CheckCircle2, Flame, Loader2, Search, Sparkles, Star, TrendingUp, X,
} from 'lucide-react'
import { apiFetch } from '../data/apiClient'
import { catalogMatches, saveSourcedProduct, type SourcedProduct } from '../data/supplierSourcing'

export type DiscoveryTab = 'high-demanding' | 'top-trending' | 'top-rated'

type DiscoveryItem = SourcedProduct & { demandIndex?: number | null; priceTotal?: number }

const META: Record<DiscoveryTab, {
  title: string
  sub: string
  badge: string
  tone: string
  icon: typeof Flame
  route: string
}> = {
  'high-demanding': {
    title: 'High Demanding Products',
    sub: 'Fastest-selling items across CJ, AliExpress, Alibaba, 1688 and DSers — ranked by published order volume and priced cheapest first.',
    badge: 'High Demand',
    tone: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
    icon: Flame,
    route: '/high-demanding',
  },
  'top-trending': {
    title: 'Top Trending',
    sub: 'Currently viral products with the strongest supplier momentum, always shown lowest landed cost first.',
    badge: 'Top Trending',
    tone: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40',
    icon: TrendingUp,
    route: '/top-trending',
  },
  'top-rated': {
    title: 'Top Rated',
    sub: 'Products rated 4.7★ and above by real buyers, with the cheapest supplier offer listed first.',
    badge: 'Top Rated',
    tone: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    icon: Star,
    route: '/top-rated',
  },
}

const currency = (value: number) => `$${(Number.isFinite(value) ? value : 0).toFixed(2)}`
const landed = (item: DiscoveryItem) => item.priceTotal ?? item.price + item.shipping
/** Suppliers like CJ and DHgate can publish a page without a price. */
const priced = (item: DiscoveryItem) => item.price > 0
const suggestedPrice = (item: DiscoveryItem) => Math.max(0.99, Math.round((item.price * 3 + item.shipping + 3) * 100) / 100)

/** Catalogue fallback so a tab is never empty when the live feeds are quiet. */
function catalogFor(tab: DiscoveryTab): DiscoveryItem[] {
  const rows = catalogMatches('', 'all', 60) as DiscoveryItem[]
  if (tab === 'top-rated') {
    return rows.filter(item => (item.rating ?? 0) >= 4.7).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || landed(a) - landed(b))
  }
  if (tab === 'high-demanding') {
    return [...rows].sort((a, b) => (b.demandIndex ?? 0) - (a.demandIndex ?? 0) || landed(a) - landed(b))
  }
  return [...rows].sort((a, b) => landed(a) - landed(b))
}

export default function DiscoveryPage({ tab, notify = () => undefined }: { tab: DiscoveryTab; notify?: (message: string) => void }) {
  const navigate = useNavigate()
  const meta = META[tab]
  const Icon = meta.icon
  const [live, setLive] = useState<DiscoveryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState<DiscoveryItem | null>(null)
  const [imported, setImported] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    apiFetch(`/api/discover-products?tab=${tab}`)
      .then(async response => {
        if (!response.ok) return { results: [] as DiscoveryItem[] }
        return (await response.json()) as { results?: DiscoveryItem[] }
      })
      .then(payload => {
        if (cancelled) return
        setLive(payload.results ?? [])
      })
      .catch(() => { if (!cancelled) setLive([]) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [tab])

  const items = useMemo(() => {
    const merged = [...live, ...(live.length < 6 ? catalogFor(tab) : [])]
    const seen = new Set<string>()
    return merged
      .filter(item => {
        const key = `${item.supplier}:${item.id}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .sort((a, b) => Number(!priced(a)) - Number(!priced(b)) || landed(a) - landed(b))
  }, [live, tab])

  const importItem = (item: DiscoveryItem) => {
    const product = saveSourcedProduct(item)
    setImported(prev => [...prev, item.id])
    notify(`${product.name.slice(0, 40)}${product.name.length > 40 ? '…' : ''} imported to My Store`)
    setDetail(null)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Icon className="h-6 w-6 text-maroon-500" /> {meta.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">{meta.sub}</p>
        </div>
        <button onClick={() => navigate('/dashboard?section=importer')} className="flex items-center gap-1.5 rounded-lg border border-glassborder px-3 py-2 text-xs font-semibold hover:bg-white/5">
          <Search className="h-3.5 w-3.5" /> Keyword search
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        <span className={`rounded-full border px-2.5 py-1 font-bold ${meta.tone}`}>{meta.badge}</span>
        <span className="rounded-full border border-glassborder px-2.5 py-1">Cheapest first</span>
        <span className="rounded-full border border-glassborder px-2.5 py-1">{items.length} products</span>
        {loading && <span className="flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> refreshing live feeds…</span>}
        {!loading && live.length === 0 && <span className="text-slate-500">live feeds quiet — showing the verified catalogue</span>}
      </div>

      {items.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <Search className="mx-auto mb-2 h-6 w-6 text-slate-600" />
          <p className="text-sm text-slate-300">No products for this tab yet.</p>
          <p className="mt-1 text-xs text-slate-500">Try the keyword search, or import a supplier link with Import by URL.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item, index) => {
            const margin = suggestedPrice(item) - item.price - item.shipping
            return (
              <button
                key={`${item.supplier}-${item.id}`}
                onClick={() => setDetail(item)}
                className="glass-card group flex flex-col overflow-hidden rounded-xl text-left transition hover:border-maroon-600/60"
              >
                <div className="relative h-40 overflow-hidden bg-navy-950">
                  {item.image
                    ? <img src={item.image} alt={item.title} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    : <div className="flex h-full w-full items-center justify-center text-[10px] text-slate-500">No photo</div>}
                  <span className={`absolute left-2 top-2 rounded-full border bg-navy-950/85 px-2 py-0.5 text-[9px] font-bold ${meta.tone}`}>
                    {index === 0 && priced(item) ? 'Cheapest Deal' : meta.badge}
                  </span>
                  {index === 0 && priced(item) && (
                    <span className="absolute right-2 top-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[9px] font-bold text-navy-950">Lowest Price</span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-3.5">
                  <div className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug">{item.title}</div>
                  <div className="mt-2 flex items-baseline justify-between">
                    {priced(item)
                      ? <span className="text-base font-extrabold">{currency(item.price)}</span>
                      : <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">Price on supplier page</span>}
                    <span className="text-[10px] text-slate-400">{item.shipping > 0 ? `+ ${currency(item.shipping)} shipping` : 'free shipping'}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500">
                    <span className="rounded-full border border-glassborder px-1.5 py-0.5 font-semibold text-slate-300">{item.supplierLabel}</span>
                    {item.rating ? <span>★ {item.rating.toFixed(1)}</span> : null}
                    {typeof item.demandIndex === 'number' ? <span>· demand {item.demandIndex}/100</span> : item.sold ? <span>· {item.sold}</span> : null}
                    {!item.live && <span>· catalog</span>}
                  </div>
                  {priced(item)
                    ? <div className="mt-2 text-[10px] text-emerald-400">Est. margin {currency(margin)} at {currency(suggestedPrice(item))}</div>
                    : <div className="mt-2 text-[10px] text-slate-500">Open the supplier page to see its price</div>}
                  <span className="mt-3 rounded-lg maroon-btn py-2 text-center text-[11px] font-bold text-white">View details & import</span>
                </div>
              </button>
            )
          })}
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-[75] flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8 backdrop-blur-sm" onClick={() => setDetail(null)}>
          <div className="glass-card w-full max-w-3xl rounded-2xl p-5" onClick={event => event.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.tone}`}>{meta.badge} · {detail.supplierLabel}</span>
                <h2 className="mt-2 text-lg font-bold leading-snug">{detail.title}</h2>
              </div>
              <button onClick={() => setDetail(null)} aria-label="Close" className="rounded-lg p-1.5 hover:bg-white/10"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <div className="h-60 overflow-hidden rounded-xl border border-glassborder bg-navy-950">
                  {detail.image
                    ? <img src={detail.image} alt={detail.title} className="h-full w-full object-contain" />
                    : <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">No supplier photo</div>}
                </div>
                {detail.variants.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {detail.variants.slice(0, 12).map(variant => (
                      <span key={variant.label} className="rounded-lg border border-glassborder px-2 py-1 text-[10px] text-slate-200">
                        {variant.label}{variant.price ? ` · ${currency(variant.price)}` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-glassborder bg-navy-900/60 p-2.5">
                    <div className="text-[9px] uppercase text-slate-500">Lowest supplier rate</div>
                    <div className="text-sm font-bold">{currency(detail.price)}</div>
                  </div>
                  <div className="rounded-lg border border-glassborder bg-navy-900/60 p-2.5">
                    <div className="text-[9px] uppercase text-slate-500">Shipping</div>
                    <div className="text-sm font-bold">{detail.shipping > 0 ? currency(detail.shipping) : 'Free'}</div>
                  </div>
                  <div className="rounded-lg border border-glassborder bg-navy-900/60 p-2.5">
                    <div className="text-[9px] uppercase text-slate-500">Rating</div>
                    <div className="text-sm font-bold">{detail.rating ? `★ ${detail.rating.toFixed(1)}` : '—'}</div>
                  </div>
                  <div className="rounded-lg border border-glassborder bg-navy-900/60 p-2.5">
                    <div className="text-[9px] uppercase text-slate-500">Demand</div>
                    <div className="text-sm font-bold">{typeof detail.demandIndex === 'number' ? `${detail.demandIndex}/100` : detail.sold ?? '—'}</div>
                  </div>
                </div>

                <div className="rounded-xl border border-glassborder bg-navy-900/60 p-3 text-[11px]">
                  <div className="flex items-center gap-1.5 text-xs font-semibold"><Sparkles className="h-3.5 w-3.5 text-maroon-500" /> Margin estimate</div>
                  <div className="mt-2 flex justify-between text-slate-400"><span>Suggested selling price</span><span className="text-slate-200">{currency(suggestedPrice(detail))}</span></div>
                  <div className="flex justify-between text-slate-400"><span>Supplier cost + shipping</span><span className="text-slate-200">{currency(detail.price + detail.shipping)}</span></div>
                  <div className="mt-1 flex justify-between border-t border-glassborder pt-1 font-bold">
                    <span>Estimated profit / unit</span>
                    <span className="text-emerald-400">{currency(suggestedPrice(detail) - detail.price - detail.shipping)}</span>
                  </div>
                </div>

                <button
                  onClick={() => importItem(detail)}
                  disabled={imported.includes(detail.id)}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold ${imported.includes(detail.id) ? 'border border-emerald-500/40 text-emerald-400' : 'maroon-btn text-white'}`}
                >
                  {imported.includes(detail.id) ? <><CheckCircle2 className="h-4 w-4" /> In My Store</> : 'Import to My Store'}
                </button>
                {detail.url && (
                  <a href={detail.url} target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-2 rounded-lg border border-glassborder py-2.5 text-sm font-semibold hover:bg-white/5">
                    <ArrowUpRight className="h-4 w-4" /> Open supplier page
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
