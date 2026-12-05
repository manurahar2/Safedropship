import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight, Flame, Link2, Package, Search, SlidersHorizontal, Sparkles, Star, TrendingUp, Truck, X,
} from 'lucide-react'
import {
  COLLECTIONS, MARKETS, SUPPLIERS, directSearchCount, feed, productByIndex, slugifyQuery, urlSearchMeta,
  type CollectionId, type MarketId, type SupplierId, type TrendProduct,
} from './catalog'
import { usePremium } from './context'
import { KEYS, useStored, type ImportedProduct } from './store'
import { applyPricing, estimateShipping, usePricingRule, type PricedProduct } from './pricing'
import { SHIP_FROM, SHIP_TO, bestLane, type Lane, type WarehouseCountry } from './shipping'
import { supplierProductUrl } from './logins'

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
  return (row.priced.profit / Math.max(0.01, spend)) * (row.product.rating / 5) / (1 + row.lane.days / 30)
}

/** Top Trending Worldwide Products: 50 first, then 50 more on every click. */
export default function TrendingGrid() {
  const { query, collection, setCollection, setQuery, fmt, searchTick, notify } = usePremium()
  const [market, setMarket] = useState<MarketId | 'all'>('all')
  const [supplier, setSupplier] = useState<SupplierId | 'all'>('all')
  const [shipFrom, setShipFrom] = useState<WarehouseCountry | 'Any'>('Any')
  const [shipTo, setShipTo] = useState<string>('United States')
  const [minRating, setMinRating] = useState(0)
  const [sort, setSort] = useState<typeof SORTS[number]['id']>('deal')
  const [visible, setVisible] = useState(BATCH)
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [rule] = usePricingRule()

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(BATCH), 0)
    return () => window.clearTimeout(timer)
  }, [query, collection, market, supplier, shipFrom, shipTo, minRating, sort])

  /* A submitted search from any view scrolls straight to the results grid. */
  useEffect(() => {
    if (!searchTick || searchTick === lastScrolledTick) return
    const timer = window.setTimeout(() => {
      lastScrolledTick = searchTick
      document.getElementById('trending')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 140)
    return () => window.clearTimeout(timer)
  }, [searchTick])

  const urlMeta = useMemo(() => urlSearchMeta(query), [query])
  const directCount = useMemo(() => (query.trim() ? directSearchCount(query) : 0), [query])
  const showImport = Boolean(query.trim()) && (Boolean(urlMeta) || directCount === 0)
  /* A URL import gets a stable id, so re-importing the same link is a no-op. */
  const urlTitle = urlMeta?.title ?? query.trim()
  const urlImportId = urlTitle ? `url-${slugifyQuery(urlTitle)}` : ''
  const urlImported = Boolean(urlImportId) && imported.some(item => item.id === urlImportId)

  const stage = (entry: ImportedProduct) => {
    setImported(current => (current.some(item => item.id === entry.id) ? current : [entry, ...current]))
  }

  const importFromUrl = () => {
    const title = urlTitle
    if (!title) return
    if (urlImported) { notify(`${title} is already in your Import List`); return }
    const sample = productByIndex(2)
    const priced = applyPricing({ cost: sample.cost, retail: sample.retail }, rule)
    stage({
      id: urlImportId,
      title,
      image: sample.image,
      cost: sample.cost,
      retail: priced.price,
      supplier: urlMeta?.supplier ?? 'AliExpress',
      sku: `URL-${Date.now().toString(36).toUpperCase().slice(-6)}`,
      description: `${title} imported from ${urlMeta?.label ?? 'a supplier URL'} — blind-safe packaging and tracked delivery.`,
      importedAt: new Date().toISOString(),
    })
    notify(`${title} imported · open My Products to publish it`)
  }

  const importProduct = (product: TrendProduct) => {
    const priced = applyPricing(product, rule)
    stage({
      id: product.id,
      title: product.title,
      image: product.image,
      cost: product.cost,
      retail: priced.price,
      supplier: product.supplier,
      sku: product.supplierSku,
      description: `${product.title} from ${product.supplier} — blind-safe packaging, tracked delivery and ${product.specs[3]?.value ?? '90-day supplier warranty'}.`,
      importedAt: new Date().toISOString(),
    })
    notify(`${product.title} added to Import List at ${fmt(priced.price)}`)
  }

  /** One click on a result opens the supplier's listing in a new tab and stages it for editing. */
  const openOnSupplier = (product: TrendProduct) => {
    if (imported.some(item => item.id === product.id)) { notify(`Opening ${product.title} on ${product.supplier} · already in Import List`); return }
    importProduct(product)
  }

  const rows = useMemo<Row[]>(() => {
    const collected = feed(
      { query, collection, market, supplier, sort: sort === 'deal' || sort === 'shipping' ? 'trending' : sort },
      visible * 2,
    )
    const priced = collected
      .map(product => ({ product, priced: applyPricing(product, rule), lane: bestLane(product, shipFrom, shipTo) }))
      .filter((row): row is Row => Boolean(row.lane) && (minRating === 0 || row.product.rating >= minRating))

    // Margin, cost and trend order already comes from the feed.
    if (sort === 'deal') priced.sort((a, b) => dealScore(b) - dealScore(a))
    else if (sort === 'shipping') priced.sort((a, b) => a.lane.days - b.lane.days)

    return priced.slice(0, visible)
  }, [query, collection, market, supplier, shipFrom, shipTo, minRating, sort, visible, rule])

  const title = collection === 'all'
    ? 'Top Trending Worldwide Products'
    : `${collectionLabel(collection)} Products`

  const clear = () => {
    setCollection('all')
    setQuery('')
    setMarket('all')
    setSupplier('all')
    setShipFrom('Any')
    setShipTo('United States')
    setMinRating(0)
  }
  const filtered = collection !== 'all' || Boolean(query) || market !== 'all' || supplier !== 'all'
    || shipFrom !== 'Any' || shipTo !== 'United States' || minRating !== 0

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
            Aggregated live from AliExpress · Alibaba · 1688 · CJ Dropshipping · DSers · China Direct Factories
            {query ? ` · matching “${query}”` : ''}
          </p>
        </div>
      </div>

      <div className="mb-3 grid gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <label className="flex flex-col gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          Market
          <select value={market} onChange={event => setMarket(event.target.value as MarketId | 'all')} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            <option value="all">All Markets</option>
            {MARKETS.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          Supplier
          <select value={supplier} onChange={event => setSupplier(event.target.value as SupplierId | 'all')} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            <option value="all">All Suppliers</option>
            {SUPPLIERS.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-[9.5px] font-bold uppercase tracking-wide text-slate-400">
          Ship from
          <select value={shipFrom} onChange={event => setShipFrom(event.target.value as WarehouseCountry | 'Any')} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            <option value="Any">Any warehouse</option>
            {SHIP_FROM.map(item => <option key={item} value={item}>{item}</option>)}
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
          <select value={sort} onChange={event => setSort(event.target.value as typeof sort)} className="sd-input !py-1.5 !text-[11px] normal-case tracking-normal">
            {SORTS.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>

      <p className="mb-3 text-[10.5px] text-slate-500">
        {rows.length} product{rows.length === 1 ? '' : 's'} can ship to <span className="font-semibold text-slate-700">{shipTo}</span>
        {shipFrom === 'Any' ? ' from the fastest supplier warehouse' : ` from ${shipFrom}`}.
      </p>

      {query.trim() !== '' && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--sd-s)' }} />
          <span className="text-[11.5px] text-slate-600">Search Results for “<span className="font-bold text-slate-900">{query}</span>”</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">({rows.length} products)</span>
          {urlImported && (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Imported</span>
          )}
          <button onClick={() => setQuery('')} className="ml-auto flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50">
            <X className="h-3 w-3" /> Clear search
          </button>
        </div>
      )}

      {showImport && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: 'var(--sd-s)' }}>
            <Link2 className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11.5px] font-bold text-slate-900">
              {urlMeta ? 'Quick Import from URL' : `AI matches generated for “${query}”`}
            </div>
            <p className="mt-0.5 text-[10.5px] leading-snug text-slate-600">
              {urlMeta
                ? `${urlMeta.host} · ${urlMeta.label}${urlMeta.supplier ? ` supplier feed` : ' marketplace'} — import “${urlMeta.title}” with variants, cost and blind-safe packaging.`
                : `No catalogue title matched exactly, so ${directCount === 0 ? 'AI-matched' : 'closest'} products from AliExpress, Alibaba, 1688, CJ and DSers are shown below.`}
            </p>
          </div>
          <button
            onClick={importFromUrl}
            className="sd-btn sd-btn-primary text-white"
            style={{ background: 'var(--sd-s)' }}
          >
            {urlImported ? 'Imported ✓' : 'Import this URL'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {rows.map(row => (
          <ProductCard
            key={row.product.id}
            row={row}
            onOpen={() => openOnSupplier(row.product)}
            onImport={() => importProduct(row.product)}
            href={supplierProductUrl(row.product.supplier, row.product.title)}
            imported={imported.some(item => item.id === row.product.id)}
            fmt={fmt}
          />
        ))}
      </div>

      {rows.length === 0 && (
        <div className="sd-card flex flex-col items-center gap-2 p-10 text-center">
          <Sparkles className="h-6 w-6 text-slate-400" />
          <div className="text-sm font-bold text-slate-700">No products match these filters</div>
          <p className="text-[11px] text-slate-500">
            Nothing in the feed can ship to {shipTo} under these filters. Try another destination, warehouse, supplier or keyword.
          </p>
          <button onClick={clear} className="sd-btn sd-btn-primary mt-1 text-white" style={{ background: 'var(--sd-s)' }}>Clear all filters</button>
        </div>
      )}

      {rows.length > 0 && (
        <div className="mt-5 flex flex-col items-center gap-2">
          <button
            onClick={() => setVisible(current => current + BATCH)}
            className="sd-btn sd-btn-primary min-w-[240px] !py-3 text-white"
            style={{ background: 'var(--sd-s)' }}
          >
            View More Products <ArrowRight className="h-4 w-4" />
          </button>
          <span className="text-[10px] text-slate-500">Showing {rows.length} unique products · 50 more load per click</span>
        </div>
      )}
    </section>
  )
}

function ProductCard({ row, onOpen, onImport, imported, fmt, href }: {
  row: Row
  onOpen: () => void
  onImport: () => void
  imported: boolean
  fmt: (value: number) => string
  href: string
}) {
  const { product, priced, lane } = row
  return (
    <article className="sd-card sd-card-hover group flex flex-col overflow-hidden">
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onOpen} className="relative block h-36 overflow-hidden bg-slate-100 text-left" aria-label={`Open ${product.title} on ${product.supplier}`}>
        <img src={product.image} alt={product.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/90 px-1.5 py-0.5 text-[8.5px] font-bold text-white">{product.marketBadge}</span>
        <span className="absolute right-1.5 top-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[8.5px] font-bold text-slate-800">
          {collectionLabel(product.collections[0])}
        </span>
        <span className="absolute bottom-1.5 left-1.5 rounded bg-white/95 px-1.5 py-0.5 text-[8.5px] font-bold text-slate-700">{product.supplier}</span>
      </a>
      <div className="flex flex-1 flex-col p-2.5">
        <a href={href} target="_blank" rel="noopener noreferrer" onClick={onOpen} className="line-clamp-2 min-h-[30px] text-left text-[11.5px] font-semibold leading-snug text-slate-900 hover:underline">
          {product.title}
        </a>
        <div className="mt-1 flex items-center gap-1 text-[9px] text-slate-500">
          <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> {product.rating}
          <span className="ml-auto flex items-center gap-0.5"><TrendingUp className="h-2.5 w-2.5" />{priced.margin}%</span>
        </div>
        <div className="mt-auto pt-2">
          <div className="flex items-baseline gap-1">
            <span className="text-[13px] font-extrabold text-slate-900">{fmt(priced.price)}</span>
            <span className="text-[9.5px] text-slate-400 line-through">{fmt(priced.compareAt)}</span>
          </div>
          <div className="flex items-center justify-between text-[9px] text-slate-500">
            <span>Cost {fmt(product.cost)} + ship {fmt(estimateShipping(product.cost))}</span>
            <span className="font-semibold text-emerald-600">{fmt(priced.profit)} profit</span>
          </div>
          <div className="mt-1 flex items-center justify-between gap-1 text-[9px] text-slate-400">
            <span className="flex min-w-0 items-center gap-0.5"><Truck className="h-2.5 w-2.5 shrink-0" /> {lane.from} · {lane.days} days</span>
            <span className="shrink-0 font-semibold text-emerald-600">{priced.margin}% margin</span>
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
              href={supplierProductUrl(product.supplier, product.title)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-slate-200 px-1.5 py-1 text-[9px] font-bold text-slate-600 hover:border-[color:var(--sd-s)] hover:text-[color:var(--sd-s)]"
              title={`Open this product on ${product.supplier}`}
            >
              Open
            </a>
          </div>
        </div>
      </div>
    </article>
  )
}
