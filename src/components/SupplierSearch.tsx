import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ExternalLink, Loader2, PackageCheck, Search, Sparkles, X } from 'lucide-react'
import { useInstalledApps } from '../data/installedApps'
import {
  SOURCING_TABS, catalogMatches, searchSourcing, saveSourcedProduct,
  type SourcedProduct, type SourcingSupplierId, type SupplierStatus,
} from '../data/supplierSourcing'
import { netProfit } from '../data/products'

const badgeTone = (live: boolean) =>
  live
    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
    : 'bg-slateblue-500/15 text-slate-200 border-slateblue-500/40'

const currency = (value: number) => `$${(Number.isFinite(value) ? value : 0).toFixed(2)}`

const guessSellingPrice = (item: SourcedProduct) =>
  Math.max(0.99, Math.round((item.price * 3 + item.shipping + 3) * 100) / 100)

/**
 * Product search across AliExpress, 1688, CJ Dropshipping, Alibaba and DSers.
 *
 * Live rows come from `/api/search-products`, which runs on SafeDropship's own
 * platform credentials. The customer never enters a key: the verified catalogue
 * fills any supplier whose live feed is quiet, so the grid is never empty.
 */
export default function SupplierSearch({ notify, onImported, guard, initialQuery = '' }: { notify: (message: string) => void; onImported?: (productId: string) => void; guard?: () => boolean; initialQuery?: string }) {
  const { count: installedCount } = useInstalledApps()
  const [tab, setTab] = useState<SourcingSupplierId>('all')
  const [installedOnly, setInstalledOnly] = useState(false)
  const [query, setQuery] = useState(initialQuery)
  const [activeQuery, setActiveQuery] = useState(initialQuery.trim().length >= 2 ? initialQuery.trim() : '')
  const [response, setResponse] = useState<{ key: string; results: SourcedProduct[]; suppliers: SupplierStatus[]; loading: boolean; message: string }>({
    key: '', results: [], suppliers: [], loading: false, message: '',
  })
  const [detail, setDetail] = useState<SourcedProduct | null>(null)
  const [imported, setImported] = useState<string[]>([])

  const resultKey = `${tab}|${activeQuery}|${installedOnly ? 'installed' : 'all'}`
  const catalogPreview = useMemo(
    () => (installedOnly ? [] : catalogMatches(activeQuery, tab)),
    [activeQuery, tab, installedOnly],
  )
  const settled = response.key === resultKey
  const results = settled ? response.results : catalogPreview
  const statuses = settled ? response.suppliers : []
  const loading = settled && response.loading

  const runSearch = async (nextTab: SourcingSupplierId, nextQuery: string, nextInstalledOnly = installedOnly) => {
    const key = `${nextTab}|${nextQuery}|${nextInstalledOnly ? 'installed' : 'all'}`
    if (nextQuery.trim().length < 2) {
      setResponse({
        key,
        results: nextInstalledOnly ? [] : catalogMatches('', nextTab),
        suppliers: [],
        loading: false,
        message: '',
      })
      return
    }
    setResponse(prev => ({ ...prev, key, loading: true }))
    const outcome = await searchSourcing(nextQuery, nextTab, nextInstalledOnly)
    setResponse({
      key,
      results: outcome.results,
      suppliers: outcome.suppliers,
      loading: false,
      message: outcome.error ?? '',
    })
  }

  const switchScope = (next: boolean) => {
    setInstalledOnly(next)
    void runSearch(tab, activeQuery, next)
  }

  const submit = () => {
    const next = query.trim()
    if (next.length < 2) { notify('Type at least two characters to search supplier catalogues'); return }
    setActiveQuery(next)
    void runSearch(tab, next)
  }

  const selectTab = (next: SourcingSupplierId) => {
    setTab(next)
    void runSearch(next, activeQuery)
  }

  // A dashboard search arrives with the keyword already chosen; run it once.
  useEffect(() => {
    if (initialQuery.trim().length < 2) return
    const timer = window.setTimeout(() => { void runSearch('all', initialQuery.trim()) }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery])

  const importProduct = (item: SourcedProduct) => {
    if (guard && !guard()) return
    const product = saveSourcedProduct(item)
    setImported(prev => [...prev, item.id])
    notify(`${product.name.slice(0, 38)}${product.name.length > 38 ? '…' : ''} imported to My Products`)
    onImported?.(product.id)
    setDetail(null)
  }

  const liveCount = results.filter(item => item.live).length
  const quiet = statuses.filter(status => !status.ok)

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-xl p-4">
        <div className="flex flex-col lg:flex-row gap-2">
          <div className="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter') submit() }}
              placeholder="Search a product keyword — e.g. magnetic charging stand"
              className="flex-1 bg-transparent text-sm outline-none placeholder-slate-500"
            />
            {query && (
              <button onClick={() => { setQuery(''); setActiveQuery('') }} className="text-slate-500 hover:text-white" aria-label="Clear search">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button onClick={submit} disabled={loading} className="maroon-btn text-white text-sm font-semibold px-5 py-2.5 rounded-lg disabled:opacity-60 flex items-center justify-center gap-2">
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Searching…</> : 'Search suppliers'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 mt-3">
          {SOURCING_TABS.map(item => (
            <button
              key={item.id}
              onClick={() => selectTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${tab === item.id
                ? 'bg-maroon-700/25 text-maroon-400 border-maroon-600/50'
                : 'bg-navy-800 border-glassborder text-slate-300 hover:border-slate-500/50'}`}
            >
              {item.label}
            </button>
          ))}
          <span className="ml-auto text-[10px] text-slate-500 self-center">
            {liveCount > 0 ? `${liveCount} live supplier result${liveCount === 1 ? '' : 's'}` : 'Verified catalogue results'} · {results.length} total
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-glassborder pt-2.5">
          <span className="text-[10px] uppercase tracking-wide text-slate-500 mr-1">Search scope</span>
          <button
            onClick={() => switchScope(true)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold transition ${installedOnly
              ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300'
              : 'border-glassborder text-slate-300 hover:border-slate-500/50'}`}
          >
            <PackageCheck className="h-3.5 w-3.5" /> My Installed Apps Only
            <span className="rounded-full bg-navy-950 px-1.5 text-[9px]">{installedCount}</span>
          </button>
          <button
            onClick={() => switchScope(false)}
            className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${!installedOnly
              ? 'border-maroon-600/50 bg-maroon-700/25 text-maroon-400'
              : 'border-glassborder text-slate-300 hover:border-slate-500/50'}`}
          >
            All Chinese Suppliers
          </button>
          {installedOnly && (
            <Link to="/apps" className="ml-auto text-[10px] text-slate-400 underline hover:text-white">
              Install more supplier apps
            </Link>
          )}
        </div>
      </div>

      {quiet.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {quiet.map(status => (
            <span key={status.id} className="px-2.5 py-1 rounded-full border border-glassborder bg-navy-900/60 text-[10px] text-slate-400">
              {status.label}: {status.message}
            </span>
          ))}
        </div>
      )}

      {results.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <Search className="w-6 h-6 text-slate-600 mx-auto mb-2" />
          <p className="text-sm text-slate-300">
            {installedOnly
              ? `No installed supplier returned a product for “${activeQuery || query}”.`
              : `No products matched “${activeQuery || query}” on this supplier.`}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {installedOnly
              ? response.message || 'Install and authorize a supplier app, or switch to All Chinese Suppliers.'
              : 'Try another keyword, switch to the All tab, or paste a product link into Import by URL.'}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <button onClick={() => switchScope(false)} className="px-3 py-1.5 rounded-lg border border-glassborder text-[11px] font-semibold hover:bg-white/5">
              Search all Chinese suppliers
            </button>
            <Link to="/apps" className="px-3 py-1.5 rounded-lg maroon-btn text-white text-[11px] font-bold">
              Open Apps &amp; Suppliers
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {results.map(item => (
            <button
              key={`${item.supplier}-${item.id}`}
              onClick={() => setDetail(item)}
              className="glass-card rounded-xl overflow-hidden text-left flex flex-col hover:border-maroon-600/60 transition group"
            >
              <div className="relative h-40 bg-navy-950 overflow-hidden">
                {item.image
                  ? <img src={item.image} alt={item.title} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  : <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500">No photo</div>}
                <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-full border text-[9px] font-bold bg-navy-950/85 ${badgeTone(item.live)}`}>
                  {item.supplierLabel}
                </span>
                {imported.includes(item.id) && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-emerald-500 text-[9px] font-bold text-navy-950">IMPORTED</span>
                )}
                {results[0]?.id === item.id && results.length > 1 && !imported.includes(item.id) && (
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-yellow-400 text-[9px] font-extrabold text-yellow-950">LOWEST PRICE</span>
                )}
              </div>
              <div className="p-3.5 flex flex-col flex-1">
                <div className="text-sm font-semibold leading-snug line-clamp-2 min-h-[2.5rem]">{item.title}</div>
                <div className="flex items-baseline justify-between mt-2">
                  {item.price > 0
                    ? <span className="text-base font-extrabold">{currency(item.price)}</span>
                    : <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">Price on supplier page</span>}
                  <span className="text-[10px] text-slate-400">
                    {item.shipping > 0 ? `+ ${currency(item.shipping)} shipping` : 'free shipping'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[10px] text-slate-500">
                  {item.moq ? <span>MOQ {item.moq}</span> : null}
                  {item.rating ? <span>· ★ {item.rating.toFixed(1)}</span> : null}
                  {item.sold ? <span>· {item.sold}</span> : null}
                  {!item.live && <span>· verified catalog</span>}
                </div>
                <span className="mt-3 py-2 rounded-lg maroon-btn text-white text-[11px] font-bold text-center">Open product details</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {detail && (
        <ProductDetail
          item={detail}
          imported={imported.includes(detail.id)}
          onClose={() => setDetail(null)}
          onImport={() => importProduct(detail)}
        />
      )}

    </div>
  )
}

function ProductDetail({ item, imported, onClose, onImport }: { item: SourcedProduct; imported: boolean; onClose: () => void; onImport: () => void }) {
  const [price, setPrice] = useState(() => String(guessSellingPrice(item)))
  const selling = Number(price) || 0
  const profit = useMemo(() => netProfit(selling, item.price, item.shipping, true), [selling, item])
  const gallery = item.images.length ? item.images : item.image ? [item.image] : []
  const [shot, setShot] = useState(0)

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8 backdrop-blur-sm" onClick={onClose}>
      <div className="glass-card w-full max-w-4xl rounded-2xl p-5" onClick={event => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold ${badgeTone(item.live)}`}>
              {item.supplierLabel} · {item.live ? 'live API result' : 'verified catalog'}
            </span>
            <h2 className="text-lg font-bold mt-2 leading-snug">{item.title}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 shrink-0" aria-label="Close product details"><X className="w-5 h-5" /></button>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="h-64 rounded-xl overflow-hidden bg-navy-950 border border-glassborder">
              {gallery[shot]
                ? <img src={gallery[shot]} alt={item.title} className="w-full h-full object-contain" />
                : <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">No supplier photo</div>}
            </div>
            {gallery.length > 1 && (
              <div className="flex gap-2 mt-2 overflow-x-auto">
                {gallery.map((src, index) => (
                  <button key={src} onClick={() => setShot(index)} className={`w-16 h-16 shrink-0 rounded-lg overflow-hidden border ${shot === index ? 'border-maroon-500' : 'border-glassborder'}`}>
                    <img src={src} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
            {item.variants.length > 0 && (
              <div className="mt-3">
                <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-1.5">Variants ({item.variants.length})</div>
                <div className="flex flex-wrap gap-1.5">
                  {item.variants.slice(0, 16).map(variant => (
                    <span key={variant.label} className="px-2 py-1 rounded-lg border border-glassborder text-[10px] text-slate-200">
                      {variant.label}{variant.price ? ` · ${currency(variant.price)}` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Supplier cost" value={item.price > 0 ? currency(item.price) : 'On supplier page'} />
              <Field label="Supplier shipping" value={item.shipping > 0 ? currency(item.shipping) : 'Free'} />
              <Field label="MOQ" value={item.moq ? String(item.moq) : '—'} />
              <Field label="Rating" value={item.rating ? `★ ${item.rating.toFixed(1)}` : '—'} />
            </div>

            <div className="rounded-xl border border-glassborder bg-navy-900/60 p-3">
              <div className="text-xs font-semibold flex items-center gap-2 mb-2"><Sparkles className="w-3.5 h-3.5 text-maroon-500" /> Profit margin calculator</div>
              <label className="text-[10px] uppercase tracking-wide text-slate-500">Your selling price (USD)</label>
              <input
                value={price}
                onChange={event => setPrice(event.target.value)}
                inputMode="decimal"
                className="mt-1 w-full px-3 py-2 rounded-lg bg-navy-950 border border-glassborder text-sm outline-none"
              />
              <div className="mt-2 space-y-1 text-[11px]">
                <Row label="Marketplace referral (15%)" value={`−${currency(profit.referral)}`} />
                <Row label="Payment (2.9% + $0.30)" value={`−${currency(profit.payment)}`} />
                <Row label="Supplier shipping" value={`−${currency(item.shipping)}`} />
                <Row label="Supplier cost" value={`−${currency(item.price)}`} />
                <Row label="Prep fee (blind repack)" value={`−${currency(profit.prepFee)}`} />
                <div className="flex justify-between pt-1 border-t border-glassborder font-bold">
                  <span>Net profit / unit</span>
                  <span className={profit.net >= 0 ? 'text-emerald-400' : 'text-red-400'}>{currency(profit.net)}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Margin</span><span>{profit.marginPct.toFixed(1)}%</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                onClick={onImport}
                disabled={imported}
                className={`w-full py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-2 ${imported ? 'border border-emerald-500/40 text-emerald-400' : 'maroon-btn text-white'}`}
              >
                {imported ? <><CheckCircle2 className="w-4 h-4" /> Already in My Products</> : 'Import to My Products'}
              </button>
              {item.url ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="w-full py-2.5 rounded-lg border border-glassborder text-sm font-semibold flex items-center justify-center gap-2 hover:bg-white/5">
                  <ExternalLink className="w-4 h-4" /> Open supplier page
                </a>
              ) : (
                <span className="text-[10px] text-slate-500 text-center">Verified catalogue item — paste its supplier link into Import by URL for the live listing.</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-navy-900/60 border border-glassborder p-2.5">
      <div className="text-[9px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-sm font-bold mt-0.5">{value}</div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-slate-400"><span>{label}</span><span className="text-slate-300">{value}</span></div>
  )
}

