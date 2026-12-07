import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, ArrowUpRight, CheckCircle2, ExternalLink, Loader2, Package, Plus, Search, Star, Store, X,
} from 'lucide-react'
import { usePremium } from './context'
import {
  cachedSearch, claimPrefetch, fetchSupplierUrl, prefetchSearch, searchLive, trendFromSource,
  type LiveResult, type LiveSupplierName,
} from './live'
import { isProductUrl, type TrendProduct } from './catalog'
import { KEYS, defaultDescription, useStored, type ImportedProduct } from './store'
import {
  applyPricing, estimateShipping, usePricingRule, type PricedProduct,
} from './pricing'
import { useStoreConnections } from './storeConnections'
import { pushToShopify } from './shopify'
import SupplierChips from './SupplierChips'

type Sort = 'default' | 'margin' | 'cost' | 'sold'

/**
 * The sourcing workspace: one search box for a keyword or a pasted product URL,
 * the supplier sources right beside it, and every result as a card that states
 * its unit cost, shipping, landed cost and expected profit before the seller
 * stages it or publishes it to a store.
 *
 * Nothing on this page is generated: every row is read from a supplier page, and
 * a supplier that cannot be read says why instead of filling the grid.
 */
export default function SearchView() {
  const { query, search, searchBusy, setSearchBusy, searchTick, notify, fmt, supplierFilter, setSupplierFilter, openStoreCenter, openProduct } = usePremium()
  const [term, setTerm] = useState(query)
  const [sort, setSort] = useState<Sort>('default')
  const [singleUnit, setSingleUnit] = useState(false)
  const [result, setResult] = useState<LiveResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  /* Paint from a saved answer on the first frame, then refresh underneath. */
  const [instant, setInstant] = useState(false)
  const [answered, setAnswered] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const startedAt = useRef(0)
  /* How old a cached reply was, worded when it arrived rather than on render. */
  const [ageLabel, setAgeLabel] = useState('')
  const [visible, setVisible] = useState(60)
  const [pushing, setPushing] = useState('')
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [rule] = usePricingRule()
  const { stores } = useStoreConnections()
  const latest = useRef(0)
  const navigate = useNavigate()

  /* The results live on their own route, so Back returns to the page before it. */
  const goBack = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/dashboard')
  }

  const supplier = (supplierFilter === 'all' ? 'all' : supplierFilter) as LiveSupplierName | 'all'

  /* Each supplier's cards land in the grid the moment its page is read. */
  const absorb = useCallback((items: TrendProduct[]) => {
    setResult(current => {
      const base = current?.items ?? []
      const ids = new Set(base.map(item => item.id))
      const fresh = items.filter(item => !ids.has(item.id))
      if (fresh.length === 0) return current
      return {
        items: [...base, ...fresh],
        statuses: current?.statuses ?? [],
        fetchedAt: Date.now(),
        source: current?.source ?? 'server',
        pagesRead: (current?.pagesRead ?? 0) + 1,
      }
    })
  }, [])

  const run = useCallback((keyword: string, only: LiveSupplierName | 'all', force = false) => {
    const ticket = latest.current + 1
    latest.current = ticket
    /* The request starts on the next tick so the effect never sets state
       synchronously; a stale reply is dropped by its ticket. */
    Promise.resolve()
      .then(() => {
        const trimmed = keyword.trim()
        setLoading(true)
        setSearchBusy(true)
        setError('')
        setAnswered(0)
        setElapsed(0)
        startedAt.current = Date.now()
        /* A saved answer for this keyword paints on the first frame; the fresh
           read replaces it when it lands, so the grid is never blank. */
        const saved = force || isProductUrl(trimmed) ? null : cachedSearch(trimmed, { supplier: only })
        setInstant(Boolean(saved))
        if (saved) setResult(saved)
        else setResult(null)
        /* A pasted product URL is read as that exact page, not as a keyword. */
        if (isProductUrl(trimmed)) {
          return fetchSupplierUrl(trimmed).then(source => {
            const product = trendFromSource(source)
            return {
              items: [product],
              statuses: [{ supplier: source.supplier, count: 1, ok: true, message: 'read from the pasted product page' }],
              fetchedAt: Date.now(),
              source: 'browser' as const,
              pagesRead: 1,
              urlRead: source.url,
            }
          })
        }

        const onPartial = (items: TrendProduct[]) => {
          if (latest.current !== ticket) return
          setAnswered(current => current + 1)
          absorb(items)
        }

        /* A prefetch started while the seller was typing has already asked the
           suppliers, so pressing Search follows it: what it has paints at once,
           the rest keeps arriving, and nothing is read twice. */
        const read = () => searchLive(trimmed, { supplier: only, force, onPartial })
        const warm = force ? null : claimPrefetch(trimmed, only)
        if (!warm) return read()
        warm.partials.forEach(onPartial)
        const stop = warm.listen(onPartial)
        return warm.result
          .then(result => (result && result.items.length > 0 ? result : null))
          .catch(() => null)
          .then(result => {
            stop()
            return result ?? read()
          })
      })
      .then(next => {
        if (latest.current !== ticket) return
        setResult(next)
        setInstant(false)
        const minutes = Math.max(0, Math.round((Date.now() - next.fetchedAt) / 60000))
        setAgeLabel(next.cached ? (minutes < 1 ? 'just now' : `${minutes} min ago`) : '')
      })
      .catch(caught => {
        if (latest.current !== ticket) return
        setResult(null)
        setInstant(false)
        setError(caught instanceof Error ? caught.message : 'The supplier storefronts did not answer')
      })
      .finally(() => {
        if (latest.current !== ticket) return
        setLoading(false)
        setSearchBusy(false)
      })
  }, [absorb, setSearchBusy])

  /* A ticking counter while suppliers are being read, so the wait is visible. */
  useEffect(() => {
    if (!loading) return
    const timer = window.setInterval(() => setElapsed(Date.now() - startedAt.current), 100)
    return () => window.clearInterval(timer)
  }, [loading])

  /* Keep the box in step with a search submitted elsewhere, without an effect. */
  const [lastQuery, setLastQuery] = useState(query)
  if (query !== lastQuery) {
    setLastQuery(query)
    setTerm(query)
    setVisible(60)
  }

  /* Every press of Search reads again — the same keyword included — and a saved
     answer paints on the first frame of that read. */
  useEffect(() => {
    run(query.trim(), supplier)
  }, [query, supplier, searchTick, run])

  /* Warm the read while the seller is still typing, so the click lands on rows
     that are already arriving instead of an empty grid. */
  useEffect(() => {
    const trimmed = term.trim()
    if (trimmed.length < 3 || trimmed === query.trim() || isProductUrl(trimmed)) return
    const timer = window.setTimeout(() => prefetchSearch(trimmed, supplier), 300)
    return () => window.clearTimeout(timer)
  }, [term, query, supplier])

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

  /** Stages the listing in My Imports and returns the staged row. */
  const stageProduct = (product: TrendProduct, priced: PricedProduct): ImportedProduct => {
    const item: ImportedProduct = {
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
    }
    setImported(current => (current.some(entry => entry.id === product.id) ? current : [item, ...current]))
    return item
  }

  const importProduct = (product: TrendProduct, priced: PricedProduct) => {
    if (imported.some(item => item.id === product.id)) {
      notify(`${product.title} is already in your Import List`)
      return
    }
    stageProduct(product, priced)
    notify(`${product.title} added to Import List at ${fmt(priced.price)}`)
  }

  /**
   * Push goes to the store that really authorized this account. Shopify publishes
   * through the server; without a connected store the product is staged and the
   * Connect store dialog opens, so nothing claims a push that did not happen.
   */
  const pushProduct = async (product: TrendProduct, priced: PricedProduct) => {
    const item = stageProduct(product, priced)
    const shopify = stores.find(entry => entry.platformId === 'shopify' && entry.oauth && entry.shop)
    if (!shopify || !shopify.shop) {
      notify(`${product.title} is in My Imports · connect Shopify to publish it`)
      openStoreCenter('shopify')
      return
    }
    if (priced.price <= 0) {
      notify(`${product.title} has no supplier price on its page — set one in My Imports first`)
      return
    }
    setPushing(product.id)
    try {
      const reply = await pushToShopify(shopify.shop, [{
        id: item.id,
        title: item.title,
        description: (item.description ?? '').trim() || defaultDescription(item),
        price: item.retail,
        image: item.image,
        sku: item.sku,
      }])
      if (reply.error || reply.failed > 0 || reply.pushed === 0) {
        notify(`Push failed · ${reply.error ?? reply.results.find(result => result.error)?.error ?? 'Shopify rejected the product'}`)
        return
      }
      setImported(current => current.map(entry => (
        entry.id === item.id
          ? { ...entry, store: shopify.name, push: { store: shopify.name, platformId: 'shopify', pushedAt: new Date().toISOString() } }
          : entry
      )))
      notify(`Pushed to ${shopify.name} · ${product.title}`)
    } finally {
      setPushing('')
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-extrabold leading-tight text-slate-900">Product Sourcing</h1>
          <p className="text-[11.5px] text-slate-500">
            Search a keyword or paste a supplier product URL. All twelve sources are searched live: AliExpress, Alibaba, 1688,
            Made-in-China, Banggood, LightInTheBox and — through the public search index — DHgate, CJ, Temu, Global Sources,
            Spocket and Zendrop.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={goBack} className="sd-btn sd-btn-ghost !py-1.5 !text-[11px]" title="Back to the previous page">
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          <button onClick={() => openStoreCenter('shopify')} className="sd-btn sd-btn-ghost !py-1.5 !text-[11px]">
            <Store className="h-3.5 w-3.5" /> My Stores
          </button>
        </div>
      </div>

      <form
        onSubmit={event => { event.preventDefault(); search(term) }}
        className="sd-card sticky top-0 z-20 space-y-2 p-2.5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              value={term}
              onChange={event => setTerm(event.target.value)}
              autoFocus
              placeholder="Keyword (wireless earbuds) or product URL (aliexpress.com/item/…)"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-slate-800 outline-none placeholder:text-slate-400"
              aria-label="Search products by keyword or product URL"
            />
            {term && (
              <button type="button" onClick={() => setTerm('')} className="rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Clear search">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="sd-btn sd-search-btn !py-2.5"
            data-busy={searchBusy ? 'true' : 'false'}
            aria-busy={searchBusy}
            title={searchBusy ? 'Reading the supplier pages' : 'Search every source'}
          >
            {searchBusy ? <Loader2 className="sd-search-spin h-3.5 w-3.5" /> : <Search className="h-3.5 w-3.5" />}
            {searchBusy ? 'Searching…' : 'Search'}
          </button>
        </div>
        <SupplierChips tone="light" />
      </form>

      {/* Result head: the keyword, per-supplier reads, and what was actually read */}
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] text-slate-600">
            {query.trim()
              ? <>Results for “<span className="font-bold text-slate-900">{query}</span>”</>
              : 'Trending products from the live supplier feeds'}
          </span>
          <span className="hidden rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 sm:inline">/search</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {loading
              ? `${items.length} products · ${answered}/12 sources · ${(elapsed / 1000).toFixed(1)}s`
              : `${items.length} products`}
          </span>
          {loading && instant && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
              saved results · refreshing live
            </span>
          )}
          {supplier !== 'all' && (
            <button
              type="button"
              onClick={() => setSupplierFilter('all')}
              className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
            >
              Source: {supplier} · clear
            </button>
          )}
          <button
            type="button"
            onClick={() => { setVisible(60); run(query.trim(), supplier, true) }}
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
            {result.urlRead
              ? `Read the page you pasted: ${result.urlRead}. The title, photo and price are copied from that listing.`
              : result.cached
                ? `Served from cache (${ageLabel}): ${result.pagesRead} supplier pages${result.source === 'server' ? ' read by the server proxy' : ' read by this browser'}.`
                : result.source === 'server'
                  ? `The server proxy read ${result.pagesRead} supplier sources for this keyword, using the public search index where a site blocks automated reads.`
                  : `This browser read ${result.pagesRead} supplier pages on its own${result.proxyNote ? ` — the server proxy was unavailable (${result.proxyNote})` : ''}.`}
            {' '}DHgate, CJ Dropshipping, Temu, Global Sources, Spocket and Zendrop block automated reads, so their listings come from the public search index; a row marked as a collection opens that supplier’s own keyword page. Where the product page itself still renders to a read, the card carries that page’s own price and photo; where it answers with a security check, the card says the price is not published.
          </p>
        )}
      </div>

      {items.length > 0 && (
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

      {loading && items.length === 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {Array.from({ length: 15 }, (_, index) => (
            <div key={index} className="sd-card animate-pulse overflow-hidden">
              <div className="h-44 bg-slate-100" />
              <div className="space-y-1.5 p-2.5">
                <div className="h-2.5 w-full rounded bg-slate-100" />
                <div className="h-2.5 w-2/3 rounded bg-slate-100" />
                <div className="h-6 w-full rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {shown.map(({ product, priced, landed }) => (
            <ResultCard
              key={product.id}
              product={product}
              priced={priced}
              landed={landed}
              fmt={fmt}
              imported={imported.some(item => item.id === product.id)}
              pushed={imported.find(item => item.id === product.id)?.push?.store ?? ''}
              pushing={pushing === product.id}
              onOpen={() => openProduct(product)}
              onImport={() => importProduct(product, priced)}
              onPush={() => void pushProduct(product, priced)}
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
                ? `${supplier} is read by the server proxy. Choose “All suppliers” to read the other sources as well, or paste a product URL.`
                : 'Try a shorter keyword, paste a product URL, or press Refresh results.'}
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

function MoneyRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-[10.5px] text-slate-500">{label}</dt>
      <dd className={`text-[11.5px] ${strong ? 'font-bold text-emerald-700' : 'font-semibold text-slate-800'}`}>{value}</dd>
    </div>
  )
}

function ResultCard({ product, priced, landed, fmt, imported, pushed, pushing, onOpen, onImport, onPush }: {
  product: TrendProduct
  priced: PricedProduct
  landed: number
  fmt: (value: number) => string
  imported: boolean
  pushed: string
  pushing: boolean
  onOpen: () => void
  onImport: () => void
  onPush: () => void
}) {
  /* The photo, the title and the supplier badge open the supplier's own page. */
  const openSupplier = () => {
    if (product.url) window.open(product.url, '_blank', 'noopener,noreferrer')
  }
  const priceKnown = product.cost > 0

  return (
    <article className="sd-card sd-card-hover group flex flex-col overflow-hidden">
      <div
        role="link"
        tabIndex={0}
        onClick={openSupplier}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openSupplier() } }}
        className="relative block h-44 cursor-pointer overflow-hidden bg-slate-100"
        title={product.url ? `Open this product on ${product.supplier}` : product.title}
      >
        <img
          src={product.image}
          alt={product.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          onError={event => { (event.currentTarget as HTMLImageElement).style.opacity = '0' }}
        />
        <span className="absolute left-1.5 top-1.5 rounded-md bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-bold text-white">{product.supplier}</span>
        {product.moqUnits && (
          <span
            className="absolute right-1.5 top-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800"
            title="This supplier sells in wholesale quantities; the price is per unit"
          >
            MOQ {product.moqUnits}
          </span>
        )}
        {product.marketBadge === 'Supplier page' && (
          <span
            className="absolute bottom-1.5 left-1.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800"
            title="This supplier blocks automated reads, so its own keyword page is listed; opening it shows the products"
          >
            Keyword page
          </span>
        )}
        {product.url && (
          <span className="absolute bottom-1.5 right-1.5 flex items-center gap-0.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
            Open <ExternalLink className="h-2.5 w-2.5" />
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-2.5">
        <button onClick={onOpen} className="line-clamp-2 min-h-[32px] text-left text-[12.5px] font-semibold leading-snug text-slate-900 hover:underline">
          {product.title}
        </button>
        <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
          {product.rating > 0
            ? <><Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" /> {product.rating}</>
            : <span className="text-slate-400">{product.specs[2]?.value ?? 'MOQ 1 unit'}</span>}
          {product.orders > 0 && <span>· {product.orders.toLocaleString('en-US')} sold</span>}
        </div>

        {/* Unit economics, one labelled line each — the CJ-style decision block. */}
        <dl className="mt-2 space-y-0.5 rounded-lg bg-slate-50 px-2 py-1.5" title="Supplier unit price, estimated supplier shipping, the landed cost and the profit after marketplace fees">
          <MoneyRow label="Unit price" value={priceKnown ? fmt(product.cost) : 'not published'} />
          <MoneyRow label="Shipping (est.)" value={priceKnown ? fmt(landed - product.cost) : '—'} />
          <MoneyRow label="Landed cost" value={priceKnown ? fmt(landed) : '—'} />
          <MoneyRow label="Est. profit" value={priceKnown ? `${fmt(priced.profit)} · ${priced.margin}%` : '—'} strong={priceKnown} />
        </dl>

        <div className="mt-2 flex items-baseline justify-between gap-1">
          <span className="text-[9.5px] font-bold uppercase tracking-wide text-slate-400">Sell at</span>
          <span className="text-[16px] font-extrabold text-slate-900" title="Suggested resale price from your pricing rule">
            {priceKnown && priced.price > 0 ? fmt(priced.price) : '—'}
          </span>
        </div>

        <div className="mt-auto space-y-1.5 pt-2">
          <button
            onClick={onImport}
            className={`sd-btn w-full !py-1.5 !text-[11px] ${imported ? 'border border-emerald-200 bg-emerald-50 text-emerald-700' : 'sd-btn-primary text-white'}`}
            style={imported ? undefined : { background: 'var(--sd-s)' }}
          >
            {imported ? <><CheckCircle2 className="h-3 w-3" /> In Import List</> : <><Plus className="h-3 w-3" /> Add to Import List</>}
          </button>
          <button
            onClick={onPush}
            disabled={pushing}
            className="sd-btn sd-btn-ghost w-full !py-1.5 !text-[11px]"
            title={pushed ? `Already pushed to ${pushed}` : 'Publish this product to your connected store'}
          >
            {pushing
              ? <><Loader2 className="h-3 w-3 animate-spin" /> Pushing…</>
              : <><Store className="h-3 w-3" /> {pushed ? `Pushed to ${pushed}` : 'Push to Store'}</>}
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
