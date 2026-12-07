import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight, CheckCircle2, ExternalLink, Loader2, Package, Plus, Search, Star, X,
} from 'lucide-react'
import { usePremium } from './context'
import { LIVE_SUPPLIERS, searchLive, type LiveResult } from './live'
import type { SupplierId, TrendProduct } from './catalog'
import { KEYS, useStored, type ImportedProduct } from './store'
import {
  applyPricing, estimateShipping, usePricingRule, type PricedProduct,
} from './pricing'

type Sort = 'default' | 'margin' | 'cost' | 'sold'

/**
 * The dedicated search page: the bar sits at the top and the live results sit
 * straight under it. The dashboard never fills with products — a search always
 * lands here, and clicking a product opens the supplier's own listing.
 */
export default function SearchView() {
  const { query, search, notify, fmt } = usePremium()
  const [term, setTerm] = useState(query)
  const [supplier, setSupplier] = useState<SupplierId | 'all'>('all')
  const [sort, setSort] = useState<Sort>('default')
  const [singleUnit, setSingleUnit] = useState(false)
  const [result, setResult] = useState<LiveResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  /* How old a cached reply was, worded when it arrived rather than on render. */
  const [ageLabel, setAgeLabel] = useState('')
  const [visible, setVisible] = useState(60)
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [rule] = usePricingRule()
  const latest = useRef(0)

  const run = useCallback((keyword: string, only: SupplierId | 'all') => {
    const ticket = latest.current + 1
    latest.current = ticket
    /* The request starts on the next tick so the effect never sets state
       synchronously; a stale reply is dropped by its ticket. */
    Promise.resolve()
      .then(() => {
        setLoading(true)
        setError('')
        return searchLive(keyword, { supplier: only })
      })
      .then(next => {
        if (latest.current !== ticket) return
        setResult(next)
        const minutes = Math.max(0, Math.round((Date.now() - next.fetchedAt) / 60000))
        setAgeLabel(next.cached ? (minutes < 1 ? 'just now' : `${minutes} min ago`) : '')
      })
      .catch(caught => {
        if (latest.current !== ticket) return
        setError(caught instanceof Error ? caught.message : 'The supplier storefronts did not answer')
      })
      .finally(() => { if (latest.current === ticket) setLoading(false) })
  }, [])

  /* Keep the box in step with a search submitted elsewhere, without an effect. */
  const [lastQuery, setLastQuery] = useState(query)
  if (query !== lastQuery) {
    setLastQuery(query)
    setTerm(query)
    setVisible(60)
  }

  useEffect(() => {
    run(query.trim(), supplier)
  }, [query, supplier, run])

  const items = result?.items ?? []
  const statuses = result?.statuses ?? []

  /* Each card carries the decision, not just the supplier's price: what it
     costs landed, and what the seller's own pricing rule turns it into. */
  const rows = items.map(product => ({
    product,
    priced: applyPricing(product, rule),
    landed: Math.round((product.cost + estimateShipping(product.cost)) * 100) / 100,
  }))
  const filtered = singleUnit ? rows.filter(row => !row.product.moqUnits) : rows
  const sorted = sort === 'default' ? filtered : [...filtered].sort((a, b) => {
    if (sort === 'margin') return b.priced.margin - a.priced.margin
    if (sort === 'cost') return a.product.cost - b.product.cost
    return b.product.orders - a.product.orders
  })
  const shown = sorted.slice(0, visible)

  const importProduct = (product: TrendProduct) => {
    if (imported.some(item => item.id === product.id)) {
      notify(`${product.title} is already in your Import List`)
      return
    }
    const priced = applyPricing(product, rule)
    setImported(current => [{
      id: product.id,
      title: product.title,
      image: product.image,
      cost: product.cost,
      retail: priced.price,
      supplier: product.supplier,
      sku: product.supplierSku,
      url: product.url,
      description: `${product.title} — sourced from ${product.supplier} with blind-safe packaging and tracked delivery.`,
      importedAt: new Date().toISOString(),
    }, ...current])
    notify(`${product.title} added to Import List at ${fmt(priced.price)}`)
  }

  return (
    <div className="space-y-3">
      <form
        onSubmit={event => { event.preventDefault(); search(term) }}
        className="sd-card sticky top-0 z-20 flex flex-wrap items-center gap-2 p-2.5"
      >
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            value={term}
            onChange={event => setTerm(event.target.value)}
            autoFocus
            placeholder="Search any product — wireless earbuds, pet brush, LED projector…"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-slate-800 outline-none placeholder:text-slate-400"
            aria-label="Search products"
          />
          {term && (
            <button type="button" onClick={() => setTerm('')} className="rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Clear search">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <select
          value={supplier}
          onChange={event => { setSupplier(event.target.value as SupplierId | 'all'); setVisible(60) }}
          className="sd-input !w-auto !py-2 !text-[12px]"
          aria-label="Supplier"
        >
          <option value="all">All live suppliers</option>
          {LIVE_SUPPLIERS.map(id => (
            <option key={id} value={id}>{id}</option>
          ))}
        </select>
        <button type="submit" className="sd-btn sd-btn-primary text-white" style={{ background: 'var(--sd-s)' }}>
          <Search className="h-3.5 w-3.5" /> Search
        </button>
      </form>

      {/* Result head: the keyword, per-supplier reads, and what was actually read */}
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] text-slate-600">
            {query.trim()
              ? <>Results for “<span className="font-bold text-slate-900">{query}</span>”</>
              : 'Trending products from the live supplier feeds'}
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {loading ? 'reading…' : `${items.length} products`}
          </span>
          <button
            type="button"
            onClick={() => { setVisible(60); run(query.trim(), supplier) }}
            className="sd-btn sd-btn-ghost ml-auto !py-1 !text-[11px]"
          >
            Refresh results
          </button>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {statuses.map(status => (
            <span
              key={status.supplier}
              title={status.message}
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${status.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
            >
              {status.supplier} · {status.ok ? `${status.count} live` : 'not read'}
            </span>
          ))}
        </div>
        {result && !loading && (
          <p className="mt-2 text-[11.5px] leading-snug text-slate-500">
            {result.cached
              ? `Served from cache (${ageLabel}): ${result.pagesRead} supplier pages${result.source === 'server' ? ' read by the server proxy' : ' read by this browser'}.`
              : result.source === 'server'
                ? `The server proxy read ${result.pagesRead} supplier pages on AliExpress, Alibaba and Made-in-China.`
                : `This browser read ${result.pagesRead} supplier pages on its own${result.proxyNote ? ` — the server proxy was unavailable (${result.proxyNote})` : ''}. The public page reader allows about 20 page reads a minute, so only the first pages of a keyword arrive; the server proxy reads more.`}
            {' '}Every other supplier site answers automated reads with a login or captcha wall, so its listings are not in this list — open the site and search there instead.
          </p>
        )}
      </div>

      {!loading && items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <label htmlFor="search-sort" className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Sort</label>
          <select
            id="search-sort"
            value={sort}
            onChange={event => { setSort(event.target.value as Sort); setVisible(60) }}
            className="sd-input !w-auto !py-1 !text-[11.5px]"
          >
            <option value="default">Best matches</option>
            <option value="margin">Best margin</option>
            <option value="cost">Lowest cost</option>
            <option value="sold">Most sold</option>
          </select>
          <button
            type="button"
            onClick={() => { setSingleUnit(value => !value); setVisible(60) }}
            title="Hide wholesale listings that need a minimum order above one unit"
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${singleUnit ? 'text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            style={singleUnit ? { background: 'var(--sd-s)' } : undefined}
          >
            Single-unit only
          </button>
          <span className="ml-auto text-[11px] text-slate-400">
            {filtered.length} of {items.length} shown · prices are suggested
          </span>
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 15 }, (_, index) => (
            <div key={index} className="sd-card animate-pulse overflow-hidden">
              <div className="h-40 bg-slate-100" />
              <div className="space-y-1.5 p-2.5">
                <div className="h-2.5 w-full rounded bg-slate-100" />
                <div className="h-2.5 w-2/3 rounded bg-slate-100" />
                <div className="h-6 w-full rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map(({ product, priced, landed }) => (
            <ResultCard
              key={product.id}
              product={product}
              priced={priced}
              landed={landed}
              fmt={fmt}
              imported={imported.some(item => item.id === product.id)}
              onImport={() => importProduct(product)}
            />
          ))}
        </div>
      )}

      {!loading && items.length > 0 && shown.length === 0 && (
        <div className="sd-card p-6 text-center text-[12px] text-slate-500">
          No single-unit listing in this search — turn off “Single-unit only” to see the wholesale ones.
        </div>
      )}

      {!loading && items.length === 0 && (
        <div className="sd-card flex flex-col items-center gap-2 p-10 text-center">
          {error ? <X className="h-6 w-6 text-rose-400" /> : <Package className="h-6 w-6 text-slate-400" />}
          <div className="text-sm font-bold text-slate-700">
            {error ? 'The supplier storefronts did not answer' : 'No live product matched this search'}
          </div>
          <p className="max-w-xl text-[12px] leading-relaxed text-slate-500">
            {error
              ? `${error}. Wait a moment and press Refresh results.`
              : supplier === 'Made-in-China'
                ? 'Made-in-China is read by the server proxy only, and that proxy is not available right now. Choose “All live suppliers” to read AliExpress instead.'
                : 'Try a shorter keyword, or press Refresh results.'}
          </p>
        </div>
      )}

      {!loading && shown.length < sorted.length && (
        <div className="flex justify-center">
          <button
            onClick={() => setVisible(current => current + 60)}
            className="sd-btn sd-btn-primary !py-2.5 min-w-[220px] text-white"
            style={{ background: 'var(--sd-s)' }}
          >
            Show more products <ArrowUpRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  )
}

function ResultCard({ product, priced, landed, fmt, imported, onImport }: {
  product: TrendProduct
  priced: PricedProduct
  landed: number
  fmt: (value: number) => string
  imported: boolean
  onImport: () => void
}) {
  /* The whole card opens the supplier's own page for this exact product. */
  const openSupplier = () => {
    if (product.url) window.open(product.url, '_blank', 'noopener,noreferrer')
  }

  return (
    <article className="sd-card group flex flex-col overflow-hidden">
      <div
        role="link"
        tabIndex={0}
        onClick={openSupplier}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openSupplier() } }}
        className="relative block h-40 cursor-pointer overflow-hidden bg-slate-100"
        title={product.url ? `Open this product on ${product.supplier}` : product.title}
      >
        <img
          src={product.image}
          alt={product.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          onError={event => { (event.currentTarget as HTMLImageElement).style.opacity = '0' }}
        />
        <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-bold text-white">{product.supplier}</span>
        {product.moqUnits && (
          <span
            className="absolute right-1.5 top-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800"
            title="This supplier sells in wholesale quantities; the price is per unit"
          >
            MOQ {product.moqUnits}
          </span>
        )}
        {product.url && (
          <span className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 rounded bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
            Open <ExternalLink className="h-2.5 w-2.5" />
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-2.5">
        <button onClick={openSupplier} className="line-clamp-2 min-h-[32px] text-left text-[12.5px] font-semibold leading-snug text-slate-900 hover:underline">
          {product.title}
        </button>
        <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
          {product.rating > 0
            ? <><Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> {product.rating}</>
            : <span className="text-slate-400">{product.specs[2]?.value ?? 'MOQ 1 unit'}</span>}
          {product.orders > 0 && <span>· {product.orders.toLocaleString('en-US')} sold</span>}
        </div>
        <div className="mt-1 text-[10.5px] leading-tight text-slate-500" title="Supplier cost, supplier cost plus estimated shipping, and net profit after marketplace fees">
          cost {fmt(product.cost)} · landed ~{fmt(landed)}
          <br />
          net {fmt(priced.profit)} ({priced.margin}%)
        </div>
        <div className="mt-auto flex items-center justify-between gap-1 pt-2">
          <span className="text-[15px] font-extrabold text-slate-900" title="Suggested resale price from your pricing rule">
            {fmt(priced.price)}
          </span>
          <button
            onClick={onImport}
            className={`sd-btn !py-1 !text-[11px] ${imported ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'sd-btn-primary text-white'}`}
            style={imported ? undefined : { background: 'var(--sd-s)' }}
          >
            {imported ? <><CheckCircle2 className="h-3 w-3" /> Added</> : <><Plus className="h-3 w-3" /> Import</>}
          </button>
        </div>
      </div>
    </article>
  )
}

/** A tiny inline spinner used while the first reply is still loading. */
export function SearchSpinner() {
  return <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
}
