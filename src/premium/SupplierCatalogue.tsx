import { useCallback, useEffect, useRef, useState } from 'react'
import { ExternalLink, Link2, Loader2, Package, Search, Sparkles } from 'lucide-react'
import { fetchSupplierUrl, searchLive } from './live'
import type { SupplierId, TrendProduct } from './catalog'
import { applyPricing, usePricingRule } from './pricing'
import { KEYS, useStored, type ImportedProduct } from './store'
import ProductImage from './ProductImage'

/** Keywords a fresh page opens on, so the catalogue is never an empty box. */
const CHIPS = ['trending products', 'phone accessories', 'kitchen gadgets', 'home essentials']

/**
 * The supplier's own catalogue, inside SafeDropship.
 *
 * Every card is a real listing read from the supplier's pages (see `live.ts`):
 * a keyword search paints each supplier's rows the moment that page lands, and
 * one press puts the product in the seller's Import List. A pasted product link
 * is read as that exact page. Nothing here is generated.
 */
export default function SupplierCatalogue({
  appId, appName, website, supplier, notify,
}: {
  appId: string
  appName: string
  website: string
  /** The supplier feed behind this app, when there is one (AliExpress today). */
  supplier?: SupplierId
  notify: (message: string) => void
}) {
  const [term, setTerm] = useState('')
  const [items, setItems] = useState<TrendProduct[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [link, setLink] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [rule] = usePricingRule()
  const ticket = useRef(0)

  const merge = (base: TrendProduct[], next: TrendProduct[]) => {
    const seen = new Set(base.map(item => item.id))
    return [...base, ...next.filter(item => !seen.has(item.id))]
  }

  const run = useCallback(async (keyword: string) => {
    if (!supplier) return
    ticket.current += 1
    const mine = ticket.current
    setLoading(true)
    setError('')
    setItems([])
    try {
      const result = await searchLive(keyword, {
        supplier,
        onPartial: partial => {
          /* Cards paint while the remaining suppliers are still being read. */
          if (ticket.current === mine) setItems(current => merge(current, partial))
        },
      })
      if (ticket.current !== mine) return
      if (result.items.length > 0) setItems(current => merge(current, result.items))
      else setError(`No live ${appName} products for “${keyword || 'today’s picks'}”. Try another keyword.`)
    } catch (err) {
      if (ticket.current === mine) setError(err instanceof Error ? err.message : `${appName} did not answer.`)
    } finally {
      if (ticket.current === mine) setLoading(false)
    }
  }, [appName, supplier])

  /* A fresh app page opens on real products instead of an empty search box.
     Deferred by a tick, so the effect never sets state during the same render. */
  useEffect(() => { void Promise.resolve().then(() => run('')) }, [run])

  const add = (product: TrendProduct) => {
    const id = `${appId}-${product.id}`
    if (imported.some(item => item.id === id)) {
      notify('That product is already in your Import List')
      return
    }
    const priced = applyPricing(product, rule).price
    setImported(current => [{
      id,
      title: product.title,
      image: product.image,
      cost: product.cost,
      retail: priced,
      supplier: product.supplier,
      sku: product.supplierSku,
      url: product.url ?? '',
      description: `${product.title} from ${product.supplier} — blind-safe packaging, tracked delivery and a 90-day supplier warranty.`,
      importedAt: new Date().toISOString(),
    }, ...current])
    notify(`${product.title.slice(0, 44)}… imported to your Import List`)
  }

  const importLink = async () => {
    const target = link.trim()
    if (!target) { setError('Paste a product link first.'); return }
    setLinkBusy(true)
    setError('')
    try {
      const source = await fetchSupplierUrl(target)
      const priced = applyPricing({ cost: source.price, retail: 0 }, rule).price
      setImported(current => [{
        id: `${appId}-url-${source.url}`,
        title: source.title,
        image: source.image,
        cost: source.price,
        retail: priced,
        supplier: source.supplier,
        sku: '',
        url: source.url,
        description: `${source.title} from ${source.supplier} — read from the pasted product page.`,
        importedAt: new Date().toISOString(),
      }, ...current])
      notify(`${source.title.slice(0, 44)}… imported from the pasted link`)
      setLink('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That product page could not be read.')
    } finally {
      setLinkBusy(false)
    }
  }

  return (
    <div className="mt-3 space-y-3">
      {supplier && (
        <div className="sd-card p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-[color:var(--sd-s)]" />
            <div className="text-sm font-bold text-slate-900">Live {appName} catalogue</div>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9.5px] font-bold text-emerald-700">Real supplier listings</span>
            <a
              href={website}
              target="_blank"
              rel="noopener noreferrer"
              className="sd-btn sd-btn-ghost ml-auto !py-1 !text-[10.5px]"
            >
              <ExternalLink className="h-3 w-3" /> Open {appName}
            </a>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <div className="flex min-w-[220px] flex-1 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-slate-400" />
              <input
                value={term}
                onChange={event => setTerm(event.target.value)}
                onKeyDown={event => { if (event.key === 'Enter') void run(term) }}
                placeholder={`Search ${appName} products`}
                aria-label={`Search ${appName} products`}
                className="w-full bg-transparent text-[11.5px] text-slate-800 outline-none"
              />
            </div>
            <button
              onClick={() => void run(term)}
              disabled={loading}
              className="sd-btn sd-btn-primary !py-1.5 !text-[11px] text-white disabled:opacity-60"
              style={{ background: 'var(--sd-s)' }}
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />} Search
            </button>
          </div>

          <div className="mt-1.5 flex flex-wrap gap-1">
            {CHIPS.map(chip => (
              <button
                key={chip}
                onClick={() => { setTerm(chip); void run(chip) }}
                className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-[color:var(--sd-s)] hover:text-[color:var(--sd-s)]"
              >
                {chip}
              </button>
            ))}
          </div>

          {error && <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10.5px] font-semibold text-amber-800">{error}</div>}

          {loading && items.length === 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {[0, 1, 2, 3].map(index => <div key={index} className="h-44 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          )}

          {items.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {items.slice(0, 24).map(product => {
                const priced = applyPricing(product, rule)
                const already = imported.some(item => item.id === `${appId}-${product.id}`)
                return (
                  <div key={product.id} className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <ProductImage src={product.image} alt={product.title} supplier={product.supplier} className="h-28 w-full object-cover" />
                    <div className="flex flex-1 flex-col p-2">
                      <div className="line-clamp-2 text-[10.5px] font-semibold leading-snug text-slate-800">{product.title}</div>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
                        <span>{product.supplier}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-bold text-slate-800">${product.cost.toFixed(2)}</span>
                      </div>
                      <div className="mt-1 text-[9.5px] text-slate-400">Your price ${priced.price.toFixed(2)}</div>
                      <div className="mt-auto flex gap-1 pt-2">
                        <button
                          onClick={() => add(product)}
                          disabled={already}
                          className="flex-1 rounded-md py-1 text-[10px] font-bold text-white disabled:opacity-50"
                          style={{ background: 'var(--sd-s)' }}
                        >
                          {already ? 'Imported' : 'Import'}
                        </button>
                        <a
                          href={product.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${product.title} on ${product.supplier}`}
                          className="flex items-center justify-center rounded-md border border-slate-200 px-1.5 text-slate-500 hover:bg-slate-50"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {!loading && items.length === 0 && !error && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-3 text-[10.5px] text-slate-500">
              <Package className="h-3.5 w-3.5" /> Search a keyword to read {appName}&apos;s own product pages.
            </div>
          )}
        </div>
      )}

      <div className="sd-card p-4">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          <Link2 className="h-4 w-4 text-slate-500" />
          <div className="text-sm font-bold text-slate-900">Import a {appName} product link</div>
          <span className="text-[10px] text-slate-500">Paste the page address — title, photo and price are read from it</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <input
            value={link}
            onChange={event => setLink(event.target.value)}
            onKeyDown={event => { if (event.key === 'Enter') void importLink() }}
            placeholder="https://www.aliexpress.com/item/100500…"
            aria-label="Product link"
            className="sd-input min-w-[220px] flex-1 !py-1.5 !text-[11px]"
          />
          <button
            onClick={() => void importLink()}
            disabled={linkBusy}
            className="sd-btn sd-btn-ghost !py-1.5 !text-[11px] disabled:opacity-60"
          >
            {linkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />} Import product
          </button>
          <a href={website} target="_blank" rel="noopener noreferrer" className="sd-btn sd-btn-ghost !py-1.5 !text-[11px]">
            <ExternalLink className="h-3.5 w-3.5" /> {appName} website
          </a>
        </div>
      </div>
    </div>
  )
}
