import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, ExternalLink, Link2, Loader2 } from 'lucide-react'
import { importFromUrl, saveSourcedProduct, type SourcedProduct } from '../data/supplierSourcing'
import { netProfit } from '../data/products'

/**
 * Paste an AliExpress / 1688 / Alibaba / CJ / DSers product link and the
 * `/api/import-url` endpoint reads its title, images, price and variants. No
 * supplier API key is involved, so this works as soon as the app is deployed.
 */
export default function ImportByUrl({
  notify,
  initialUrl = '',
  autoRun = false,
  onImported,
  guard,
}: {
  notify: (message: string) => void
  initialUrl?: string
  autoRun?: boolean
  onImported?: (productId: string) => void
  /** Returns false when the plan's product limit is reached. */
  guard?: () => boolean
}) {
  const [url, setUrl] = useState(initialUrl)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<SourcedProduct | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const run = async (target: string) => {
    const link = target.trim()
    if (!link) { setError('Paste a product link first.'); return }
    setLoading(true)
    setError('')
    setResult(null)
    setSaved(null)
    const outcome = await importFromUrl(link)
    setLoading(false)
    if (!outcome.ok) { setError(outcome.error); return }
    setResult(outcome.product)
    notify('Product data fetched — review it, then import')
  }

  const started = useRef('')
  useEffect(() => {
    if (!autoRun || !initialUrl || started.current === initialUrl) return
    started.current = initialUrl
    void run(initialUrl)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl, autoRun])

  const save = () => {
    if (!result) return
    if (guard && !guard()) return
    const product = saveSourcedProduct(result)
    setSaved(product.id)
    notify(`${product.name.slice(0, 40)}… imported to My Products`)
    onImported?.(product.id)
  }

  const profit = result ? netProfit(result.price * 3 + result.shipping + 3, result.price, result.shipping, true) : null

  return (
    <div className="glass-card rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="text-sm font-semibold flex items-center gap-2"><Link2 className="w-4 h-4 text-maroon-500" /> Import by URL</div>
        <span className="text-[10px] text-slate-500">AliExpress · 1688 · Alibaba · CJ Dropshipping · DSers</span>
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          value={url}
          onChange={event => setUrl(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') void run(url) }}
          placeholder="https://www.aliexpress.com/item/100500…"
          className="flex-1 px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-500"
        />
        <button
          onClick={() => void run(url)}
          disabled={loading}
          className="maroon-btn text-white text-sm font-semibold px-5 py-2.5 rounded-lg disabled:opacity-60 flex items-center justify-center gap-2"
        >
          {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Fetching…</> : 'Fetch product'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {result && (
        <div className="flex flex-col sm:flex-row gap-3 p-3 rounded-lg bg-navy-900/60 border border-glassborder">
          <div className="w-full sm:w-28 h-28 shrink-0 rounded-lg overflow-hidden bg-navy-950 border border-glassborder">
            {result.image
              ? <img src={result.image} alt={result.title} className="w-full h-full object-cover" />
              : <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500">No image</div>}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold leading-snug line-clamp-2">{result.title}</div>
            <div className="text-[11px] text-slate-400 mt-1">{result.supplierLabel} · supplier link</div>
            <div className="flex flex-wrap gap-3 text-[11px] mt-2">
              <span>Cost <b className="text-white">${result.price.toFixed(2)}</b></span>
              <span>Shipping <b className="text-white">${result.shipping.toFixed(2)}</b></span>
              {result.variants.length > 0 && <span>Variants <b className="text-white">{result.variants.length}</b></span>}
              {profit && <span>Est. net / unit <b className="text-emerald-400">${profit.net.toFixed(2)}</b></span>}
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              <button onClick={save} className="px-3 py-2 rounded-lg maroon-btn text-white text-xs font-semibold flex items-center gap-1.5">
                {saved ? <CheckCircle2 className="w-3.5 h-3.5" /> : null} {saved ? 'Imported' : 'Import to My Products'}
              </button>
              <a href={result.url} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5 flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5" /> Supplier page
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
