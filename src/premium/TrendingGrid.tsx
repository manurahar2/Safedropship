import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight, ExternalLink, Flame, Package, RefreshCw, Search, SlidersHorizontal, Star, TrendingUp, Truck, X,
} from 'lucide-react'
import { CATEGORY_TERMS, COLLECTIONS, SUPPLIERS, type CollectionId, type SupplierId, type TrendProduct } from './catalog'
import { LIVE_SUPPLIERS, searchLive, type LiveStatus } from './live'
import { usePremium } from './context'
import { KEYS, useStored, type ImportedProduct } from './store'
import { applyPricing, estimateShipping, usePricingRule, type PricedProduct } from './pricing'
import { SHIP_TO, bestLane, type Lane, type WarehouseCountry } from './shipping'
import { supplierHomeUrl, supplierProductUrl } from './logins'
import ProductImage from './ProductImage'

const BATCH = 50

/** Search scrolling is per submitted search, not per Home view mount. */
let lastScrolledTick = 0

const SORTS = [
  { id: 'deal', label: 'Best Deal' },
  { id: 'trending', label: 'Most Trending' },
  { id: 'margin', label: 'Highest Profit Margin' },
  { id: 'shipping', label: 'Fastest Shipping' },
  { id: 'cost', label: 'Lowest Cost' },
] as const

const RATINGS = [
  { value: 0, label: 'Any rating' },
  { value: 4, label: '4.0+' },
  { value: 4.5, label: '4.5+' },
  { value: 4.7, label: '4.7+' },
] as const

type Row = { product: TrendProduct; priced: PricedProduct; lane: Lane }

const collectionLabel = (id: CollectionId) => COLLECTIONS.find(item => item.id === id)?.label ?? id

/** Profit per dollar spent, weighted by rating and slowed down by transit time. */
const dealScore = (row: Row) => {
  const spend = row.product.cost + estimateShipping(row.product.cost)
  return (row.priced.profit / Math.max(0.01, spend)) * (Math.max(row.product.rating, 3.6) / 5) / (1 + row.lane.days / 30)
}

type Feed = { key: string; items: TrendProduct[]; statuses: LiveStatus[]; error: string }

/** Top Trending Worldwide Products, read live from the supplier storefronts. */
export default function TrendingGrid() {
  const { query, collection, setCollection, setQuery, fmt, searchTick, notify } = usePremium()
  const [supplier, setSupplier] = useState<SupplierId | 'all'>('all')
  const [shipFrom, setShipFrom] = useState<WarehouseCountry | 'Any'>('Any')
  const [shipTo, setShipTo] = useState<string>('United States')
  const [minRating, setMinRating] = useState(0)
  /* No explicit pick: a keyword search shows the cheapest offers, browsing keeps Best Deal. */
  const [sortChoice, setSortChoice] = useState<typeof SORTS[number]['id'] | null>(null)
  const sort = sortChoice ?? (query.trim() ? 'cost' : 'deal')
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [rule] = usePricingRule()
  const [feed, setFeed] = useState<Feed>({ key: '', items: [], statuses: [], error: '' })
  const [shown, setShown] = useState<{ key: string; count: number }>({ key: '', count: BATCH })
  const [refresh, setRefresh] = useState(0)
  /* Remembers which refresh already re-read the storefronts, so it runs once. */
  const forced = useRef(0)

  /* A collection chip searches the phrase its suppliers answer, so every category
     works for every keyword instead of sending a label like “In Demand” out. */
  const term = query.trim() || (collection === 'all' ? '' : CATEGORY_TERMS[collection])
  /* The reply is stored with the request it answers, so a stale feed never shows. */
  const requestKey = `${supplier}|${term}|${refresh}`
  const loading = feed.key !== requestKey
  const visible = shown.key === requestKey ? shown.count : BATCH

  useEffect(() => {
    const controller = new AbortController()
    let alive = true
    const force = refresh > 0 && forced.current !== refresh
    forced.current = refresh
    searchLive(term, { supplier, signal: controller.signal, trending: !term, force })
      .then(result => {
        if (!alive) return
        setFeed({ key: requestKey, items: result.items, statuses: result.statuses, error: '' })
      })
      .catch(caught => {
        if (!alive || controller.signal.aborted) return
        const message = caught instanceof Error ? caught.message : 'The supplier feeds did not answer'
        setFeed({ key: requestKey, items: [], statuses: [], error: message })
      })
    return () => { alive = false; controller.abort() }
  }, [term, supplier, requestKey, refresh])

  /* A submitted search from any view scrolls straight to the results grid. */
  useEffect(() => {
    if (!searchTick || searchTick === lastScrolledTick) return
    const timer = window.setTimeout(() => {
      lastScrolledTick = searchTick
      document.getElementById('trending')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 140)
    return () => window.clearTimeout(timer)
  }, [searchTick])

  const importProduct = (product: TrendProduct) => {
    if (imported.some(item => item.id === product.id)) { notify(`${product.title} is already in your Import List`); return }
    const priced = applyPricing(product, rule)
    /* An unpriced listing imports with its price unset rather than with a figure
       the card never showed. */
    const retail = product.cost > 0 ? priced.price : 0
    setImported(current => [{
      id: product.id,
      title: product.title,
      image: product.image,
      cost: product.cost,
      retail,
      supplier: product.supplier,
      sku: product.supplierSku,
      url: product.url,
      description: `${product.title} — sourced from ${product.supplier} with blind-safe packaging and tracked delivery.`,
      importedAt: new Date().toISOString(),
    }, ...current])
    notify(retail > 0
      ? `${product.title} added to Import List at ${fmt(retail)}`
      : `${product.title} added to Import List — set your price after opening the supplier page`)
  }

  const rows = useMemo<Row[]>(() => {
    const priced = feed.items
      .map(product => ({ product, priced: applyPricing(product, rule), lane: bestLane(product, shipFrom, shipTo) }))
      .filter((row): row is Row => Boolean(row.lane) && (minRating === 0 || row.product.rating >= minRating))

    /* A listing that publishes no price cannot be compared on cost — the supplier
       page has to be opened for that. Those rows sit after every priced row in
       every sort order instead of winning at “$0”. */
    const unpriced = (row: Row) => (row.product.cost > 0 ? 0 : 1)
    if (sort === 'deal') priced.sort((a, b) => unpriced(a) - unpriced(b) || dealScore(b) - dealScore(a))
    else if (sort === 'shipping') priced.sort((a, b) => unpriced(a) - unpriced(b) || a.lane.days - b.lane.days)
    else if (sort === 'margin') priced.sort((a, b) => unpriced(a) - unpriced(b) || b.priced.margin - a.priced.margin)
    else if (sort === 'cost') priced.sort((a, b) => unpriced(a) - unpriced(b) || a.product.cost - b.product.cost)
    else priced.sort((a, b) => unpriced(a) - unpriced(b) || b.product.orders - a.product.orders)

    return priced.slice(0, visible)
  }, [feed.items, shipFrom, shipTo, minRating, sort, visible, rule])

  const title = collection === 'all'
    ? 'Top Trending Worldwide Products'
    : `${collectionLabel(collection)} Products`

  const clear = () => {
    setCollection('all')
    setQuery('')
    setSupplier('all')
    setShipFrom('Any')
    setShipTo('United States')
    setMinRating(0)
  }
  const filtered = collection !== 'all' || Boolean(query) || supplier !== 'all'
    || shipFrom !== 'Any' || shipTo !== 'United States' || minRating !== 0

  const live = feed.statuses.filter(status => status.ok)

  return (
    <section id="trending" className="scroll-mt-28">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-[color:var(--sd-s)]" />
            <h2 className="text-xl font-extrabold text-slate-900">{title}</h2>
            {filtered && (
              <button onClick={clear} className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50">
                <X className="h-3 w-3" /> Clear Filter
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[11.5px] text-slate-500">
            Read live from the supplier storefronts{collection === 'all' ? '' : ` for “${CATEGORY_TERMS[collection]}”`}
            {query ? ` · matching “${query}”` : ''} · every card opens the supplier’s own page
          </p>
        </div>
        <button
          onClick={() => setRefresh(current => current + 1)}
          disabled={loading}
          className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]"
          title="Read the supplier storefronts again, bypassing the saved snapshot"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> Refresh live feed
        </button>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2">
        <span className="mr-1 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          {term ? 'Open this search on the supplier sites' : 'Browse the supplier sites directly'}
        </span>
        {SUPPLIERS.map(name => (
          <a
            key={name}
            href={term ? supplierProductUrl(name, term) : supplierHomeUrl(name)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-[color:var(--sd-s)] hover:text-[color:var(--sd-s)]"
          >
            {name} ↗
          </a>
        ))}
      </div>

      <div className="mb-3 grid gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <label className="flex flex-col gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          Live supplier
          <select value={supplier} onChange={event => setSupplier(event.target.value as SupplierId | 'all')} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            <option value="all">All live suppliers</option>
            {LIVE_SUPPLIERS.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          Ship from
          <select value={shipFrom} onChange={event => setShipFrom(event.target.value as WarehouseCountry | 'Any')} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            <option value="Any">Any warehouse</option>
            <option value="China">China</option>
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          Ship to
          <select value={shipTo} onChange={event => setShipTo(event.target.value)} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            {SHIP_TO.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          Minimum rating
          <select value={minRating} onChange={event => setMinRating(Number(event.target.value))} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            {RATINGS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          <span className="flex items-center gap-1"><SlidersHorizontal className="h-3 w-3" /> Sort by</span>
          <select value={sort} onChange={event => setSortChoice(event.target.value as typeof sort)} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            {SORTS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[10.5px] text-slate-500">
        {loading ? (
          <span className="flex items-center gap-1 font-semibold text-slate-600">
            <RefreshCw className="h-3 w-3 animate-spin" /> Reading live supplier listings…
          </span>
        ) : (
          <span>
            <span className="font-semibold text-slate-700">{rows.length}</span> live product{rows.length === 1 ? '' : 's'} can ship to{' '}
            <span className="font-semibold text-slate-700">{shipTo}</span>
          </span>
        )}
        {feed.statuses.map(status => (
          <span
            key={status.supplier}
            className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${status.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
            title={status.message}
          >
            {status.supplier} · {status.ok ? `${status.count} live` : 'no live match'}
          </span>
        ))}
      </div>

      {query.trim() !== '' && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--sd-s)' }} />
          <span className="text-[11.5px] text-slate-600">Search Results for “<span className="font-bold text-slate-900">{query}</span>”</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">({rows.length} products)</span>
          {live.length > 0 && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              {live.map(status => status.supplier).join(' + ')} live
            </span>
          )}
          <button onClick={() => setQuery('')} className="ml-auto flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50">
            <X className="h-3 w-3" /> Clear search
          </button>
        </div>
      )}

      {loading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }, (_, index) => (
            <div key={index} className="sd-card animate-pulse overflow-hidden">
              <div className="h-36 bg-slate-100" />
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
          {rows.map(row => (
            <ProductCard
              key={row.product.id}
              row={row}
              onImport={() => importProduct(row.product)}
              imported={imported.some(item => item.id === row.product.id)}
              fmt={fmt}
            />
          ))}
        </div>
      )}

      {!loading && rows.length === 0 && (
        <div className="sd-card flex flex-col items-center gap-2 p-10 text-center">
          <Package className="h-6 w-6 text-slate-400" />
          <div className="text-sm font-bold text-slate-700">
            {feed.error ? 'The supplier storefronts did not answer' : 'No live product matches these filters'}
          </div>
          <p className="max-w-xl text-[11px] text-slate-500">
            {feed.error
              ? `${feed.error}. The supplier pages may be rate-limiting this browser — wait a moment and press Refresh live feed, or open the search straight on the supplier site above.`
              : `Nothing read from AliExpress or Alibaba can ship to ${shipTo} under these filters. Clear the filters, lower the minimum rating, or open the keyword on the supplier site above.`}
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-1.5">
            <button onClick={clear} className="sd-btn sd-btn-primary text-white" style={{ background: 'var(--sd-s)' }}>Clear all filters</button>
            <button onClick={() => setRefresh(current => current + 1)} className="sd-btn sd-btn-ghost"><RefreshCw className="h-3.5 w-3.5" /> Refresh live feed</button>
          </div>
        </div>
      )}

      {!loading && rows.length > 0 && rows.length < feed.items.length && (
        <div className="mt-5 flex flex-col items-center gap-2">
          <button
            onClick={() => setShown({ key: requestKey, count: visible + BATCH })}
            className="sd-btn sd-btn-primary min-w-[240px] !py-3 text-white"
            style={{ background: 'var(--sd-s)' }}
          >
            View More Products <ArrowRight className="h-4 w-4" />
          </button>
          <span className="text-[10px] text-slate-500">Showing {rows.length} of {feed.items.length} live products</span>
        </div>
      )}
    </section>
  )
}

function ProductCard({ row, onImport, imported, fmt }: {
  row: Row
  onImport: () => void
  imported: boolean
  fmt: (value: number) => string
}) {
  const { product, priced, lane } = row
  const priceKnown = product.cost > 0
  const href = product.url ?? supplierProductUrl(product.supplier, product.title)
  return (
    <article className="sd-card sd-card-hover group flex flex-col overflow-hidden">
      <a href={href} target="_blank" rel="noopener noreferrer" className="relative block h-36 overflow-hidden bg-slate-100 text-left" aria-label={`Open ${product.title} on ${product.supplier}`}>
        <ProductImage
          src={product.image}
          alt={product.title}
          supplier={product.supplier}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/90 px-1.5 py-0.5 text-[8.5px] font-bold text-white">{product.marketBadge}</span>
        <span className="absolute bottom-1.5 left-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[8.5px] font-bold text-slate-700">{product.supplier}</span>
      </a>
      <div className="flex flex-1 flex-col p-2.5">
        <a href={href} target="_blank" rel="noopener noreferrer" className="line-clamp-2 min-h-[30px] text-left text-[11.5px] font-semibold leading-snug text-slate-900 hover:underline">
          {product.title}
        </a>
        <div className="mt-1 flex items-center gap-1 text-[9px] text-slate-500">
          {product.rating > 0
            ? <><Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> {product.rating}</>
            : <span className="text-slate-400">{product.specs[2]?.value ?? 'MOQ 1 unit'}</span>}
          {priceKnown && (
            <span className="ml-auto flex items-center gap-0.5"><TrendingUp className="h-2.5 w-2.5" />{priced.margin}%</span>
          )}
        </div>
        <div className="mt-auto pt-2">
          {priceKnown ? (
            <>
              <div className="flex items-baseline gap-1">
                <span className="text-[13px] font-extrabold text-slate-900">{fmt(priced.price)}</span>
                <span className="text-[9.5px] text-slate-400 line-through">{fmt(priced.compareAt)}</span>
              </div>
              <div className="flex items-center justify-between text-[9px] text-slate-500">
                <span>Cost {fmt(product.cost)} + ship {fmt(estimateShipping(product.cost))}</span>
                <span className="font-semibold text-emerald-600">{fmt(priced.profit)} profit</span>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1">
              <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-800">Price on supplier page</span>
            </div>
          )}
          <div className="mt-1 flex items-center justify-between gap-1 text-[9px] text-slate-400">
            <span className="flex min-w-0 items-center gap-0.5"><Truck className="h-2.5 w-2.5 shrink-0" /> {lane.from} · {lane.days} days</span>
            {priceKnown && <span className="shrink-0 font-semibold text-emerald-600">{priced.margin}% margin</span>}
          </div>
          <div className="mt-1.5 flex items-center gap-1">
            <button
              onClick={onImport}
              className={`sd-btn flex-1 !px-1.5 !py-1 !text-[9.5px] ${imported ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'sd-btn-primary text-white'}`}
              style={imported ? undefined : { background: 'var(--sd-s)' }}
            >
              <Package className="h-3 w-3" /> {imported ? 'Imported ✓' : 'Import'}
            </button>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-0.5 rounded-lg border border-slate-200 px-1.5 py-1 text-[9px] font-bold text-slate-600 hover:border-[color:var(--sd-s)] hover:text-[color:var(--sd-s)]"
              title={`Open this product on ${product.supplier}`}
            >
              Open <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>
      </div>
    </article>
  )
}
