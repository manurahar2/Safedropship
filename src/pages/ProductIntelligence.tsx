import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Shield, ShieldCheck, ArrowLeft, Star, TrendingUp, Activity, Warehouse, Lock,
  CheckCircle2, X, Globe, AlertTriangle, DollarSign,
  Store, Truck, Clock, Package, BadgeCheck, Flame, LineChart, ArrowRight
} from 'lucide-react'
import {
  safetyMeta, valueTier, demandLevel, netProfit,
  type Product, type Routing
} from '../data/products'
import { apiService, applyRule, ruleLabel, type PricingRule } from '../data/apiService'
import { useStore } from '../data/useStore'
import TranslationBadge from '../components/TranslationBadge'
import ProductRevenue from '../components/ProductRevenue'
import OfferRibbon from '../components/OfferRibbon'
import ProductMediaGallery from '../components/ProductMediaGallery'
import ProductVariantMatrix from '../components/ProductVariantMatrix'
import VariantEditor from '../components/VariantEditor'
import ProductSpecsAZ from '../components/ProductSpecsAZ'
import ProductShippingCard from '../components/ProductShippingCard'
import { showcaseProduct } from '../data/marketplace'

const channels = ['Amazon US', 'Amazon UK', 'Shopify Store', 'eBay UK', 'Etsy', 'Flipkart']

const usd = (v: number) => `$${v.toFixed(2)}`

export default function ProductIntelligence() {
  const { id = '' } = useParams()
  const { products } = useStore()
  const product = products.find(item => item.id === id) ?? showcaseProduct(id)
  if (!product) return <MissingProduct />
  return <ProductView key={product.id} product={product} />
}

function ProductView({ product }: { product: Product }) {
  const navigate = useNavigate()
  const [toast, setToast] = useState('')
  const notify = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast(''), 2800)
  }
  const addToList = () => {
    setImported(true)
    notify(`Added ${product.name} to your Import List · ready to push to any store`)
  }

  const { rules, launches } = useStore()
  const saved = launches[product.id]
  const storageKey = `safedropship.pricing.${product.id}`
  const persisted = (() => {
    try { const raw = window.localStorage.getItem(storageKey); if (raw) return JSON.parse(raw) } catch { /* ignore */ }
    return null
  })()
  const [variantId, setVariantId] = useState(product.variants[0].id)
  const [imported, setImported] = useState(false)
  const [ruleId, setRuleId] = useState(persisted?.ruleId ?? saved?.ruleId ?? rules[0]?.id ?? '')
  const [priceStr, setPriceStr] = useState(persisted?.priceStr ?? (saved?.price ?? product.price).toFixed(2))
  const [shippingStr, setShippingStr] = useState(persisted?.shippingStr ?? (saved?.shipping ?? product.shipping).toFixed(2))
  const [routing, setRouting] = useState<Routing>(persisted?.routing ?? saved?.routing ?? (product.badge === 'prep' ? 'prep' : 'direct'))
  const [metric, setMetric] = useState<'demand' | 'price'>('demand')
  const [pushOpen, setPushOpen] = useState(false)
  const [pricingMode, setPricingMode] = useState<'auto' | 'manual'>(persisted?.pricingMode ?? 'auto')
  const [compareAtStr, setCompareAtStr] = useState(persisted?.compareAtStr ?? (product.price * 1.3).toFixed(2))
  const [shipFrom, setShipFrom] = useState(persisted?.shipFrom ?? product.origin.country)
  const [courierId, setCourierId] = useState(persisted?.courierId ?? 'sd-express')
  const [selectedChannels, setSelectedChannels] = useState<string[]>(saved?.channels ?? ['Amazon US'])
  const [published, setPublished] = useState<string[]>(saved?.channels ?? [])

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ ruleId, priceStr, shippingStr, routing, pricingMode, compareAtStr, shipFrom, courierId }))
    } catch { /* ignore */ }
  }, [storageKey, ruleId, priceStr, shippingStr, routing, pricingMode, compareAtStr, shipFrom, courierId])

  const variant = product.variants.find(v => v.id === variantId) ?? product.variants[0]
  const cost = Number((product.cost + variant.costDelta).toFixed(2))
  const price = Math.max(0, Number(priceStr) || 0)
  const shipping = Math.max(0, Number(shippingStr) || 0)
  const profit = netProfit(price, cost, shipping, routing === 'prep')
  const tier = valueTier(price)
  const demand = demandLevel(product.demand.score)

  const publish = () => {
    apiService.products.launch(product.id, {
      channels: selectedChannels,
      price,
      shipping,
      routing,
      ruleId,
    })
    setPublished(selectedChannels)
    setPushOpen(false)
    notify(`Published to ${selectedChannels.join(', ')} · ${usd(price)} · Shield active`)
  }

  return (
    <div className="min-h-screen bg-navy-900 text-white">
      <OfferRibbon />
      <header className="sticky top-0 z-40 border-b border-glassborder bg-navy-900/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 h-16 flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="flex items-center gap-2 text-sm text-slate-300 hover:text-white transition">
            <ArrowLeft className="w-4 h-4" /> <span className="hidden sm:inline">Back to workspace</span>
          </button>
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500">
            <span>/</span><span>Product Discovery</span><span>/</span><span className="text-slate-300">Intelligence</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" /> SafeDropship Shield: 100% Policy Safe
            </span>
            <span className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slateblue-600/15 border border-slateblue-500/30 text-[11px] font-semibold text-slate-200">
              <Lock className="w-3.5 h-3.5 text-emerald-400" /> Native page · 0 external redirects
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 lg:px-6 pt-5 pb-36 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-widest text-slate-500">
              <span>{product.category}</span><span>·</span><span>{product.sku}</span>
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold mt-2 leading-tight max-w-2xl">{product.name}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${safetyMeta[product.badge].cls}`}>
                {safetyMeta[product.badge].label}
              </span>
              <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${tier.cls}`}>{tier.label}</span>
              <span className="px-2.5 py-1 rounded-full bg-navy-800 border border-glassborder text-[10px] font-semibold text-slate-300">
                {product.sanitized} restricted terms sanitized
              </span>
            </div>
          </div>
          <div className="glass-card rounded-xl px-4 py-3 flex items-center gap-3">
            <BadgeCheck className="w-8 h-8 text-emerald-400 shrink-0" />
            <div>
              <div className="text-sm font-semibold">{product.supplier}</div>
              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                <Star className="w-3 h-3 text-amber-400 fill-amber-400" /> {product.supplierRating}
                <span>· {product.supplierOrders} orders</span>
                <span>· {product.supplierYears} yrs audited</span>
              </div>
            </div>
          </div>
        </div>

        <TranslationBadge product={product} />

        <Scorecard product={product} tier={tier} demand={demand} profit={profit} price={price} cost={cost} routing={routing} />

        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-5">
            <ProductMediaGallery product={product} />

            <ProductVariantMatrix product={product} variantId={variantId} onColorChange={setVariantId} />
            <VariantEditor product={product} />

            <div className="glass-card rounded-2xl p-5">
              <div className="font-semibold mb-3 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-maroon-500" /> Why this listing wins</div>
              <ul className="space-y-2.5">
                {product.highlights.map(h => (
                  <li key={h} className="flex gap-2.5 text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> {h}
                  </li>
                ))}
              </ul>
              <div className="mt-4 border-t border-glassborder pt-3">
                <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-2">Specifications</div>
                <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
                  {product.specs.map(([label, value]) => (
                    <div key={label} className="flex items-start justify-between gap-3 text-xs border-b border-glassborder/60 py-1.5">
                      <span className="text-slate-400 shrink-0">{label}</span>
                      <span className="text-slate-200 text-right">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <ProductSpecsAZ product={product} variantId={variantId} />

            <SupplierAudit product={product} onRequestRepack={() => { setRouting('prep'); notify('Routing switched to SafeDropship Prep Warehouse · blind repack queued') }} routing={routing} />
          </div>

          <div className="lg:col-span-5 space-y-5">
            <ProductShippingCard product={product} onPush={() => setPushOpen(true)} onAdd={addToList} added={imported} />
            <Benchmark product={product} cost={cost} price={price} profit={profit} routing={routing} />
            <TrendPanel product={product} metric={metric} setMetric={setMetric} />
            <PublishPanel
              product={product}
              rules={rules}
              priceStr={priceStr}
              setPriceStr={setPriceStr}
              shippingStr={shippingStr}
              setShippingStr={setShippingStr}
              ruleId={ruleId}
              setRuleId={setRuleId}
              cost={cost}
              routing={routing}
              setRouting={setRouting}
              profit={profit}
              price={price}
              published={published}
              onPublish={() => setPushOpen(true)}
              pricingMode={pricingMode}
              setPricingMode={setPricingMode}
              compareAtStr={compareAtStr}
              setCompareAtStr={setCompareAtStr}
              shipFrom={shipFrom}
              setShipFrom={setShipFrom}
              courierId={courierId}
              setCourierId={setCourierId}
            />
          </div>
        </div>

        <ProductRevenue product={product} />
      </main>

      <div className="fixed bottom-0 inset-x-0 z-40 border-t border-glassborder bg-navy-950/95 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 py-3 flex flex-wrap items-center gap-3">
          <div className="hidden sm:flex w-11 h-11 rounded-lg overflow-hidden bg-navy-800 border border-glassborder shrink-0 items-center justify-center">
            {product.image ? <img src={product.image} alt={product.name} className="w-full h-full object-cover" /> : <Package className="w-4 h-4 text-slate-500" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate">{product.name}</div>
            <div className="text-[10px] text-slate-400 truncate">
              {variant.label} · {routing === 'prep' ? 'Prep warehouse +$0.35/unit' : 'Direct blind-safe supplier'} · {usd(price)}
            </div>
          </div>
          <div className="hidden md:flex items-center gap-6">
            <div className="text-right">
              <div className="text-[10px] text-slate-500 uppercase">Net / unit</div>
              <div className="text-sm font-bold text-emerald-400">{usd(profit.net)}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-slate-500 uppercase">Margin</div>
              <div className="text-sm font-bold">{profit.marginPct.toFixed(1)}%</div>
            </div>
          </div>
          <button onClick={() => setPushOpen(true)} className="maroon-btn text-white text-sm font-semibold px-4 sm:px-5 py-2.5 rounded-lg flex items-center gap-2">
            <Store className="w-4 h-4" />
            {published.length ? `Published · ${published.length} store${published.length > 1 ? 's' : ''}` : 'Push to My Store'}
          </button>
        </div>
      </div>

      {pushOpen && (
        <PushModal
          product={product}
          price={price}
          profit={profit}
          routing={routing}
          variantLabel={variant.label}
          selected={selectedChannels}
          setSelected={setSelectedChannels}
          onClose={() => setPushOpen(false)}
          onPublish={publish}
        />
      )}

      {toast && (
        <div className="fixed bottom-24 right-6 z-[60] flex items-center gap-2 px-4 py-3 rounded-xl bg-navy-800 border border-emerald-500/40 shadow-2xl text-sm max-w-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> {toast}
        </div>
      )}
    </div>
  )
}

function Scorecard({ product, tier, demand, profit, price, cost, routing }: {
  product: Product
  tier: ReturnType<typeof valueTier>
  demand: ReturnType<typeof demandLevel>
  profit: ReturnType<typeof netProfit>
  price: number
  cost: number
  routing: Routing
}) {
  return (
    <section className="glass-card rounded-2xl p-5 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-maroon-500" />
          <h2 className="font-semibold">Market Demand & Value Scorecard</h2>
        </div>
        <span className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-400 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Auto-loaded · 30-day window · refreshed 18s ago
        </span>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-4 flex items-center gap-4">
          <div className="relative w-28 h-28 shrink-0">
            <svg viewBox="0 0 120 120" className="w-28 h-28 -rotate-90">
              <circle cx="60" cy="60" r="50" fill="none" stroke="#1e293b" strokeWidth="10" />
              <circle cx="60" cy="60" r="50" fill="none" stroke="url(#demandGrad)" strokeWidth="10" strokeLinecap="round"
                strokeDasharray={`${(product.demand.score / 100) * 314} 314`} />
              <defs>
                <linearGradient id="demandGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#9F1239" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-extrabold leading-none">{product.demand.score}</span>
              <span className="text-[9px] text-slate-400 uppercase tracking-wider mt-0.5">/ 100</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500">Live Market Demand & Trend Score</div>
            <div className={`inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${demand.cls}`}>
              <Flame className="w-3.5 h-3.5" /> {demand.label}
            </div>
            <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">{product.demand.note}</p>
          </div>
        </div>

        <div className="xl:col-span-5 space-y-3">
          <div className="bg-navy-900/60 border border-glassborder rounded-xl p-3.5">
            <div className="text-[10px] uppercase tracking-wide text-slate-500">30-Day Sales Velocity</div>
            <div className="text-sm font-semibold mt-1">{product.demand.velocity}</div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="bg-navy-900/60 border border-glassborder rounded-xl p-3.5">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Search Trend Growth</div>
              <div className="flex items-center gap-1.5 mt-1 text-emerald-400 text-sm font-bold">
                <TrendingUp className="w-4 h-4" /> {product.demand.trend} Rising
              </div>
            </div>
            <div className="bg-navy-900/60 border border-glassborder rounded-xl p-3.5">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Competition Saturation</div>
              <div className="text-sm font-semibold mt-1 leading-snug">{product.demand.saturation}</div>
            </div>
          </div>
        </div>

        <div className="xl:col-span-3">
          <div className={`rounded-xl border p-4 h-full ${tier.cls}`}>
            <div className="text-[10px] uppercase tracking-widest opacity-80">Selling Value Tier</div>
            <div className="text-base font-extrabold mt-1">{tier.label}</div>
            <div className="text-[11px] font-semibold opacity-90">{tier.range}</div>
            <p className="text-[11px] mt-2 leading-relaxed text-slate-300">{tier.reason}</p>
            <div className="mt-3 pt-3 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
              <div className="flex justify-between"><span>Price</span><span className="font-bold text-white">{usd(price)}</span></div>
              <div className="flex justify-between"><span>Cost</span><span className="font-bold text-white">{usd(cost)}</span></div>
              <div className="flex justify-between"><span>Net / unit</span><span className="font-bold text-emerald-300">{usd(profit.net)}</span></div>
              <div className="flex justify-between"><span>Routing</span><span className="font-bold text-white">{routing === 'prep' ? 'Prep +$0.35' : 'Direct'}</span></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Benchmark({ product, cost, price, profit, routing }: {
  product: Product
  cost: number
  price: number
  profit: ReturnType<typeof netProfit>
  routing: Routing
}) {
  const lo = Math.min(product.market.low, cost, price)
  const hi = Math.max(product.market.high, price, product.market.avg)
  const pos = (v: number) => `${Math.min(100, Math.max(0, ((v - lo) / Math.max(hi - lo, 0.01)) * 100))}%`

  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="font-semibold flex items-center gap-2"><DollarSign className="w-4 h-4 text-maroon-500" /> Price & Margin Benchmark</div>
        <span className="text-[10px] text-slate-400">live</span>
      </div>

      <div className="space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Supplier factory cost</span>
          <span className="font-semibold">{usd(cost)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Avg market selling price</span>
          <span className="font-semibold">{usd(product.market.avg)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Competitor high / low</span>
          <span className="font-semibold">{usd(product.market.high)} <span className="text-slate-500">/</span> {usd(product.market.low)}</span>
        </div>
        <div className="text-[10px] text-slate-500">Across Amazon, eBay, Etsy & Shopify in the last 30 days.</div>
      </div>

      <div className="mt-4">
        <div className="relative h-2 rounded-full bg-gradient-to-r from-slateblue-600/70 via-emerald-500/60 to-maroon-600/80">
          <span className="absolute -top-1 w-2.5 h-4 rounded-sm bg-white shadow" style={{ left: `calc(${pos(price)} - 5px)` }} />
        </div>
        <div className="flex justify-between text-[10px] text-slate-500 mt-1.5">
          <span>{usd(product.market.low)}</span>
          <span className="text-slate-200 font-semibold">Your price {usd(price)}</span>
          <span>{usd(product.market.high)}</span>
        </div>
      </div>

      <div className="mt-4 pt-4 border-t border-glassborder space-y-2 text-xs">
        <div className="flex items-center justify-between"><span className="text-slate-400">Marketplace referral fee (15%)</span><span className="text-slate-300">−{usd(profit.referral)}</span></div>
        <div className="flex items-center justify-between"><span className="text-slate-400">Payment processing (2.9% + $0.30)</span><span className="text-slate-300">−{usd(profit.payment)}</span></div>
        <div className="flex items-center justify-between"><span className="text-slate-400">Supplier shipping</span><span className="text-slate-300">−{usd(Math.max(0, price - profit.net - cost - profit.referral - profit.payment - profit.prepFee))}</span></div>
        <div className="flex items-center justify-between"><span className="text-slate-400">Prep warehouse fee</span><span className="text-slate-300">−{usd(profit.prepFee)}</span></div>
        <div className="flex items-center justify-between pt-2 border-t border-glassborder">
          <span className="font-semibold">Estimated net profit / unit</span>
          <span className={`font-extrabold ${profit.net > 0 ? 'text-emerald-400' : 'text-red-400'}`}>{usd(profit.net)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Net margin</span>
          <span className="font-semibold">{profit.marginPct.toFixed(1)}%</span>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 text-[10px] text-slate-400">
        <Warehouse className="w-3.5 h-3.5 text-maroon-500" /> {routing === 'prep' ? 'Prep Warehouse repack included in this margin.' : 'Direct blind-safe routing · no prep fee.'}
      </div>
    </div>
  )
}

function TrendPanel({ product, metric, setMetric }: {
  product: Product
  metric: 'demand' | 'price'
  setMetric: (m: 'demand' | 'price') => void
}) {
  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="font-semibold flex items-center gap-2"><LineChart className="w-4 h-4 text-maroon-500" /> 30-Day Demand & Price Trend</div>
        <div className="flex rounded-lg overflow-hidden border border-glassborder">
          {(['demand', 'price'] as const).map(m => (
            <button key={m} onClick={() => setMetric(m)}
              className={`px-2.5 py-1 text-[10px] font-semibold transition ${metric === m ? 'bg-maroon-700/40 text-white' : 'bg-navy-900/60 text-slate-400 hover:text-slate-200'}`}>
              {m === 'demand' ? 'Demand' : 'Avg price'}
            </button>
          ))}
        </div>
      </div>

      <TrendChart values={metric === 'demand' ? product.demandTrend : product.priceTrend} metric={metric} />

      <div className="mt-4 pt-4 border-t border-glassborder">
        <div className="flex items-center justify-between mb-2">
          <div className="text-[10px] uppercase tracking-wide text-slate-500 flex items-center gap-1.5"><Globe className="w-3.5 h-3.5" /> Top selling regions</div>
          <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1"><TrendingUp className="w-3 h-3" /> {product.demand.trend}</span>
        </div>
        <div className="space-y-2">
          {product.regions.map(r => (
            <div key={r.name} className="flex items-center gap-2 text-[11px]">
              <span className="w-28 text-slate-300 truncate">{r.name}</span>
              <div className="flex-1 h-1.5 rounded-full bg-navy-800 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-slateblue-600 to-maroon-600" style={{ width: `${Math.min(100, r.pct * 2.4)}%` }} />
              </div>
              <span className="w-8 text-right text-slate-400">{r.pct}%</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 px-3 py-2 rounded-lg bg-maroon-700/15 border border-maroon-600/40 text-[11px] font-semibold text-slate-100">
          <Store className="w-3.5 h-3.5 text-maroon-500" /> Best performing on: {product.market.bestOn}
        </div>
      </div>
    </div>
  )
}

function TrendChart({ values, metric }: { values: number[]; metric: 'demand' | 'price' }) {
  const [hover, setHover] = useState<number | null>(null)
  const w = 320
  const h = 110
  const padX = 8
  const padY = 12
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => ({
    x: padX + (i * (w - padX * 2)) / Math.max(values.length - 1, 1),
    y: h - padY - ((v - min) / span) * (h - padY * 2),
    v,
  }))
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const area = `${line} L${pts[pts.length - 1].x.toFixed(1)},${h - padY} L${pts[0].x.toFixed(1)},${h - padY} Z`
  const active = hover ?? values.length - 1
  const gradient = `trend-grad-${metric}`

  return (
    <div>
      <div className="flex items-center justify-between text-[10px] mb-1">
        <span className="text-slate-500">{metric === 'demand' ? 'Demand index (0–100)' : 'Average market price (USD)'}</span>
        <span className="text-slate-200 font-semibold">
          Day {active + 1} · {metric === 'demand' ? pts[active].v : usd(pts[active].v)}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9F1239" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#9F1239" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map(g => (
          <line key={g} x1={padX} x2={w - padX} y1={h * g} y2={h * g} stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
        ))}
        <path d={area} fill={`url(#${gradient})`} />
        <path d={line} fill="none" stroke="#BE123C" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
        <line x1={pts[active].x} x2={pts[active].x} y1={padY / 2} y2={h - padY} stroke="rgba(226,232,240,0.35)" strokeDasharray="3 3" />
        <circle cx={pts[active].x} cy={pts[active].y} r="3.5" fill="#fff" stroke="#BE123C" strokeWidth="2" />
        {pts.map((p, i) => (
          <rect key={i} x={p.x - (w / values.length) / 2} y={0} width={w / values.length} height={h} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      <div className="flex justify-between text-[9px] text-slate-500">
        <span>Day 1</span><span>Day 10</span><span>Day 20</span><span>Day 30</span>
      </div>
    </div>
  )
}

function SupplierAudit({ product, routing, onRequestRepack }: {
  product: Product
  routing: Routing
  onRequestRepack: () => void
}) {
  const risky = product.badge === 'risk'
  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="font-semibold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400" /> Supplier verification & packaging audit</div>
        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${safetyMeta[product.badge].cls}`}>{product.badge === 'safe' ? 'Passed' : product.badge === 'prep' ? 'Repack needed' : 'Failed'}</span>
      </div>
      <div className="text-xs text-slate-400 mb-3">{product.supplier} · {product.supplierYears} years audited · {product.supplierOrders} orders fulfilled</div>
      <ul className="space-y-2">
        {product.audit.map(item => {
          const fail = risky && /branded|invoice|dispute|manual|above/i.test(item)
          return (
            <li key={item} className={`flex gap-2 text-xs ${fail ? 'text-amber-300' : 'text-slate-300'}`}>
              {fail ? <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />}
              {item}
            </li>
          )
        })}
      </ul>
      {risky && routing !== 'prep' && (
        <button onClick={onRequestRepack} className="mt-4 w-full py-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-300 text-xs font-semibold hover:bg-amber-500/15 transition">
          Route via Prep Warehouse · blind repack +$0.35/unit
        </button>
      )}
      {risky && routing === 'prep' && (
        <div className="mt-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-400 font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5" /> Blind repack booked — this listing becomes marketplace safe at the prep center.
        </div>
      )}
    </div>
  )
}

function PublishPanel({ product, rules, priceStr, setPriceStr, shippingStr, setShippingStr, ruleId, setRuleId, cost, routing, setRouting, profit, price, published, onPublish, pricingMode, setPricingMode, compareAtStr, setCompareAtStr, shipFrom, setShipFrom, courierId, setCourierId }: {
  product: Product
  rules: PricingRule[]
  priceStr: string
  setPriceStr: (v: string) => void
  shippingStr: string
  setShippingStr: (v: string) => void
  ruleId: string
  setRuleId: (v: string) => void
  cost: number
  routing: Routing
  setRouting: (r: Routing) => void
  profit: ReturnType<typeof netProfit>
  price: number
  published: string[]
  onPublish: () => void
  pricingMode: 'auto' | 'manual'
  setPricingMode: (m: 'auto' | 'manual') => void
  compareAtStr: string
  setCompareAtStr: (v: string) => void
  shipFrom: string
  setShipFrom: (v: string) => void
  courierId: string
  setCourierId: (v: string) => void
}) {
  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="font-semibold flex items-center gap-2 mb-3"><Truck className="w-4 h-4 text-maroon-500" /> Fulfilment & pricing</div>

      <div className="space-y-2">
        <button onClick={() => setRouting('direct')}
          className={`w-full text-left p-3 rounded-xl border transition ${routing === 'direct' ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-glassborder bg-navy-900/50 hover:border-slate-500/50'}`}>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Direct Verified Blind-Safe Supplier
            <span className="ml-auto text-[10px] text-emerald-400">included</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Supplier ships straight to your buyer with no logo, invoice or insert.</div>
        </button>
        <button onClick={() => setRouting('prep')}
          className={`w-full text-left p-3 rounded-xl border transition ${routing === 'prep' ? 'border-maroon-600/60 bg-maroon-700/15' : 'border-glassborder bg-navy-900/50 hover:border-slate-500/50'}`}>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Warehouse className="w-4 h-4 text-maroon-500" /> Route via SafeDropship Prep Warehouse
            <span className="ml-auto text-[10px] text-maroon-300">+$0.35/unit</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Blind repack, FNSKU labels and quality photos before it reaches the buyer.</div>
        </button>
      </div>

      <div className="mt-4 flex rounded-lg overflow-hidden border border-glassborder">
        {(['auto', 'manual'] as const).map(m => (
          <button key={m} onClick={() => setPricingMode(m)}
            className={`flex-1 py-2 text-[11px] font-semibold transition ${pricingMode === m ? 'bg-maroon-700/30 text-maroon-500' : 'bg-navy-900/60 text-slate-400 hover:text-slate-200'}`}>
            {m === 'auto' ? 'Auto Mode' : 'Manual Mode'}
          </button>
        ))}
      </div>

      {pricingMode === 'auto' && (
        <div className="mt-3 text-[10px] text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3 h-3" /> Auto: price, compare-at & route from global Pricing & Shipping Settings.
        </div>
      )}

      <div className="mt-4 space-y-3">
        <label className="block text-[10px] uppercase tracking-wide text-slate-500">
          Saved DSers-style pricing rule
          <select
            value={ruleId}
            onChange={e => {
              const next = rules.find(rule => rule.id === e.target.value)
              setRuleId(e.target.value)
              if (next) {
                const result = applyRule(next, cost)
                setPriceStr(result.price.toFixed(2))
                setShippingStr(result.shipping.toFixed(2))
              }
            }}
            className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-xs text-white outline-none">
            {rules.map(rule => <option key={rule.id} value={rule.id} className="bg-navy-900">{ruleLabel(rule)}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[10px] uppercase tracking-wide text-slate-500">Your selling price ($)
            <input value={priceStr} onChange={e => setPriceStr(e.target.value)} inputMode="decimal" disabled={pricingMode === 'auto'}
              className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none disabled:opacity-60" />
          </label>
          <label className="text-[10px] uppercase tracking-wide text-slate-500">Compare-at price ($)
            <input value={compareAtStr} onChange={e => setCompareAtStr(e.target.value)} inputMode="decimal" disabled={pricingMode === 'auto'}
              className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none disabled:opacity-60" />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-[10px] uppercase tracking-wide text-slate-500">Shipping per unit ($)
            <input value={shippingStr} onChange={e => setShippingStr(e.target.value)} inputMode="decimal" disabled={pricingMode === 'auto'}
              className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none disabled:opacity-60" />
          </label>
          <label className="text-[10px] uppercase tracking-wide text-slate-500">Ship From warehouse
            <select value={shipFrom} onChange={e => setShipFrom(e.target.value)} disabled={pricingMode === 'auto'}
              className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-xs text-white outline-none disabled:opacity-60">
              {['China', 'India', 'US', 'UK', 'EU', 'Korea', 'Japan'].map(c => <option key={c} value={c} className="bg-navy-900">{c}</option>)}
            </select>
          </label>
        </div>
        <label className="block text-[10px] uppercase tracking-wide text-slate-500">Courier / shipping method
          <select value={courierId} onChange={e => setCourierId(e.target.value)} disabled={pricingMode === 'auto'}
            className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-xs text-white outline-none disabled:opacity-60">
            {['sd-express', 'dhl', 'fedex', 'ups', 'yandex', '4px', 'usps', 'delhivery', 'bluedart', 'aramex'].map(c => <option key={c} value={c} className="bg-navy-900">{c}</option>)}
          </select>
        </label>
      </div>

      <div className="mt-4 flex items-center justify-between text-xs bg-navy-900/60 border border-glassborder rounded-lg p-3">
        <div>
          <div className="text-[10px] uppercase text-slate-500">Net profit / unit</div>
          <div className={`text-base font-extrabold ${profit.net > 0 ? 'text-emerald-400' : 'text-red-400'}`}>{usd(profit.net)}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase text-slate-500">Margin</div>
          <div className="text-base font-extrabold">{profit.marginPct.toFixed(1)}%</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase text-slate-500">Price</div>
          <div className="text-base font-extrabold">{usd(price)}</div>
        </div>
      </div>

      <button onClick={onPublish} className="mt-3 w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold flex items-center justify-center gap-2">
        <Store className="w-4 h-4" /> {published.length ? `Published to ${published.length} store${published.length > 1 ? 's' : ''} · update` : 'Push to My Store'}
      </button>
      <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500">
        <Lock className="w-3 h-3 text-emerald-400" /> Publishes through the SafeDropship API — no supplier login, no external tab.
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
        <Clock className="w-3 h-3 text-slate-400" /> Price & stock re-sync every 15 minutes after launch.
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
        <Package className="w-3 h-3 text-slate-400" /> {product.variants.length} variants · {product.sku}
      </div>
    </div>
  )
}

function PushModal({ product, price, profit, routing, variantLabel, selected, setSelected, onClose, onPublish }: {
  product: Product
  price: number
  profit: ReturnType<typeof netProfit>
  routing: Routing
  variantLabel: string
  selected: string[]
  setSelected: (v: string[]) => void
  onClose: () => void
  onPublish: () => void
}) {
  const toggle = (channel: string) => {
    setSelected(selected.includes(channel) ? selected.filter(c => c !== channel) : [...selected, channel])
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="glass-card rounded-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between mb-1">
          <div>
            <div className="font-semibold">Push to My Store</div>
            <div className="text-xs text-slate-400 mt-0.5">Publishes natively from SafeDropship — you never leave this page.</div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-white/10 rounded"><X className="w-5 h-5" /></button>
        </div>

        <div className="mt-4 rounded-xl bg-navy-900/60 border border-glassborder p-3 flex items-center gap-3">
          <div className="w-12 h-12 rounded-lg overflow-hidden bg-navy-800 shrink-0 flex items-center justify-center">
            {product.image ? <img src={product.image} alt={product.name} className="w-full h-full object-cover" /> : <Package className="w-5 h-5 text-slate-500" />}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">{product.name}</div>
            <div className="text-[10px] text-slate-400">{variantLabel} · {routing === 'prep' ? 'Prep warehouse +$0.35' : 'Direct blind-safe'} · {usd(price)}</div>
          </div>
          <div className="ml-auto text-right shrink-0">
            <div className="text-[10px] text-slate-500 uppercase">Net / unit</div>
            <div className="text-sm font-bold text-emerald-400">{usd(profit.net)}</div>
          </div>
        </div>

        <div className="mt-4 text-[10px] uppercase tracking-wide text-slate-500">Publish to</div>
        <div className="grid sm:grid-cols-2 gap-2 mt-2">
          {channels.map(channel => {
            const on = selected.includes(channel)
            return (
              <button key={channel} onClick={() => toggle(channel)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold text-left transition ${on ? 'border-maroon-600/60 bg-maroon-700/20' : 'border-glassborder bg-navy-900/50 text-slate-300 hover:border-slate-500/50'}`}>
                <span className={`w-4 h-4 rounded border flex items-center justify-center ${on ? 'bg-maroon-600 border-maroon-600' : 'border-slate-500'}`}>
                  {on && <CheckCircle2 className="w-3 h-3 text-white" />}
                </span>
                {channel}
              </button>
            )
          })}
        </div>

        <div className="mt-4 space-y-1.5 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> AI policy sanitizer runs before the listing goes live</div>
          <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Blind-shipping lock attached to every future order</div>
          <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Saved pricing rule applied automatically</div>
        </div>

        <button onClick={onPublish} disabled={selected.length === 0}
          className="mt-5 w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2">
          <Store className="w-4 h-4" /> {selected.length === 0 ? 'Select a store to publish' : `Publish to ${selected.length} store${selected.length > 1 ? 's' : ''}`}
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}

function MissingProduct() {
  const navigate = useNavigate()
  return (
    <div className="min-h-screen bg-navy-900 text-white flex items-center justify-center p-6">
      <div className="glass-card rounded-2xl p-8 max-w-md text-center">
        <Package className="w-10 h-10 text-maroon-500 mx-auto" />
        <h1 className="text-xl font-bold mt-3">This product is not in your vault</h1>
        <p className="text-sm text-slate-400 mt-2">The page is native to SafeDropship, but this record was removed or never imported.</p>
        <button onClick={() => navigate('/dashboard')} className="mt-5 px-5 py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold flex items-center gap-2 mx-auto">
          <Shield className="w-4 h-4" /> Back to product discovery
        </button>
      </div>
    </div>
  )
}
