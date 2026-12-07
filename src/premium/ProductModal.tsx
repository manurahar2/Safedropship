import { useState } from 'react'
import {
  AlertTriangle, Check, ExternalLink, Heart, Minus, Package, Plus, ShieldCheck, ShoppingCart, Star, Store, Truck, X,
} from 'lucide-react'
import { type TrendProduct } from './catalog'
import { usePremium } from './context'
import { KEYS, useStored, type CartLine, type ImportedProduct } from './store'
import { useStoreConnections } from './storeConnections'
import { applyPricing, estimateShipping, usePricingRule } from './pricing'
import { SHIP_TO, bestLane } from './shipping'
import { supplierProductUrl } from './logins'

type MarketplaceId = 'Amazon' | 'Shopify' | 'eBay' | 'TikTok Shop'

const MARKETPLACES: Record<MarketplaceId, { referral: number; fixed: number; label: string }> = {
  Amazon: { referral: 0.15, fixed: 0, label: '15% referral' },
  Shopify: { referral: 0.029, fixed: 0.3, label: '2.9% + $0.30' },
  eBay: { referral: 0.1325, fixed: 0, label: '13.25% final value' },
  'TikTok Shop': { referral: 0.06, fixed: 0, label: '6% referral' },
}

/** Full product detail with the live marketplace profit, COGS and shipping maths. */
export default function ProductModal({ product, onClose }: { product: TrendProduct; onClose: () => void }) {
  const { notify, fmt, openStoreCenter } = usePremium()
  const { stores } = useStoreConnections()
  const [rule] = usePricingRule()
  const priced = applyPricing(product, rule)
  const [gallery, setGallery] = useState(0)
  const [favourites, setFavourites] = useStored<string[]>(KEYS.favourites, [])
  const [cart, setCart] = useStored<CartLine[]>(KEYS.cart, [])
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [price, setPrice] = useState(priced.price.toFixed(2))
  const [cost, setCost] = useState(product.cost.toFixed(2))
  const [shippingCost, setShippingCost] = useState('4.00')
  const [ads, setAds] = useState('2.50')
  const [returnBuffer, setReturnBuffer] = useState('3')
  const [marketplace, setMarketplace] = useState<MarketplaceId>('Amazon')
  const [destination, setDestination] = useState('United States')
  const [qty, setQty] = useState(1)

  const selling = Math.max(0, Number(price) || 0)
  const unitCost = Math.max(0, Number(cost) || 0)
  const shipFlat = Math.max(0, Number(shippingCost) || 0)
  const adSpend = Math.max(0, Number(ads) || 0)
  const returnPct = Math.min(100, Math.max(0, Number(returnBuffer) || 0))
  const lane = bestLane(product, 'Any', destination)
  const shipPerUnit = estimateShipping(unitCost)
  const fees = MARKETPLACES[marketplace]

  const referral = selling * fees.referral + fees.fixed
  const platformCommission = selling * 0.02
  const processing = selling * 0.025
  const returns = selling * (returnPct / 100)
  const feeTotal = referral + platformCommission + processing + returns
  const netProfit = Math.round((selling - unitCost - shipFlat - adSpend - feeTotal) * 100) / 100
  const netMargin = selling > 0 ? (netProfit / selling) * 100 : 0
  const cogs = unitCost + shipFlat + adSpend
  const variableRate = fees.referral + 0.02 + 0.025 + returnPct / 100
  const breakEven = variableRate < 1 ? Math.ceil(((unitCost + shipFlat + adSpend + fees.fixed) / (1 - variableRate)) * 100) / 100 : 0
  const landed = (unitCost + shipPerUnit) * qty

  const favourite = favourites.includes(product.id)
  const inCart = cart.find(line => line.id === product.id)
  const alreadyImported = imported.some(item => item.id === product.id)

  const toggleFavourite = () => {
    setFavourites(current => (current.includes(product.id) ? current.filter(id => id !== product.id) : [product.id, ...current]))
    notify(favourite ? 'Removed from favourites' : 'Added to favourites')
  }

  const addToCart = () => {
    const current = cart
    const existing = current.find(line => line.id === product.id)
    setCart(existing
      ? current.map(line => (line.id === product.id ? { ...line, qty: line.qty + qty } : line))
      : [...current, { id: product.id, qty }])
    notify(`${qty} × ${product.title} added to cart`)
  }

  const saveImported = (retail: number) => {
    setImported(current => {
      const entry: ImportedProduct = {
        id: product.id, title: product.title, image: product.image, cost: unitCost,
        retail, supplier: product.supplier, sku: product.supplierSku,
        description: `${product.title} from ${product.supplier} — blind-safe packaging, tracked delivery and ${product.specs[3]?.value ?? 'a 90-day supplier warranty'}.`,
        importedAt: new Date().toISOString(),
      }
      return current.some(item => item.id === product.id)
        ? current.map(item => (item.id === product.id ? entry : item))
        : [entry, ...current]
    })
  }

  const applyAndImport = () => {
    saveImported(selling)
    notify(`${product.title} priced at ${fmt(selling)} and added to Import List`)
  }

  const importTo = (store: string) => {
    saveImported(selling)
    notify(`${product.title} staged in Import List at ${fmt(selling)} · push it to ${store} from there`)
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" onClick={onClose}>
      <div className="sd-card flex max-h-[93dvh] w-full max-w-5xl flex-col overflow-hidden" onClick={event => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="sd-chip bg-slate-900 text-white">{product.marketBadge}</span>
              <span className="sd-chip border border-slate-200 bg-white text-slate-600">{product.supplier}</span>
            </div>
            <h2 className="mt-1 text-lg font-extrabold leading-tight text-slate-900">{product.title}</h2>
            <div className="mt-0.5 flex items-center gap-3 text-[11px] text-slate-500">
              {/* Only a rating or an order count the supplier published is shown. */}
              {product.rating > 0
                ? <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />{product.rating}</span>
                : <span className="text-slate-400">No rating published</span>}
              {product.orders > 0 && <span>{product.orders.toLocaleString()} orders</span>}
              <span className="font-mono">{product.supplierSku}</span>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close product"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid flex-1 gap-5 overflow-y-auto p-4 lg:grid-cols-[1.05fr_1fr]">
          {/* Gallery + specs */}
          <div className="min-w-0">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <img src={product.gallery[gallery]} alt={product.title} className="h-64 w-full object-cover" />
            </div>
            <div className="mt-2 flex gap-2 overflow-x-auto">
              {product.gallery.slice(0, 4).map((image, index) => (
                <button key={`${image}-${index}`} onClick={() => setGallery(index)} className={`shrink-0 overflow-hidden rounded-lg border-2 ${gallery === index ? 'border-[color:var(--sd-s)]' : 'border-transparent'}`}>
                  <img src={image} alt="" className="h-14 w-16 object-cover" />
                </button>
              ))}
            </div>
            <a
              href={supplierProductUrl(product.supplier, product.title)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[10.5px] font-bold text-slate-700 hover:border-[color:var(--sd-s)] hover:text-[color:var(--sd-s)]"
            >
              <ExternalLink className="h-3 w-3" /> View this product on {product.supplier}
            </a>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {product.specs.map(spec => (
                <div key={spec.label} className="rounded-lg bg-slate-50 px-2.5 py-2">
                  <div className="text-[9px] font-bold uppercase tracking-wide text-slate-400">{spec.label}</div>
                  <div className="text-[11px] font-semibold text-slate-800">{spec.value}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10.5px] text-emerald-700">
              <ShieldCheck className="h-4 w-4 shrink-0" /> Blind-safe packaging, no supplier invoice, tracking verified before sync.
            </div>
          </div>

          {/* Calculators + actions */}
          <div className="min-w-0 space-y-3">
            <div className="rounded-xl border border-slate-200 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500">Marketplace profit &amp; fee calculator</div>
                <select value={marketplace} onChange={event => setMarketplace(event.target.value as MarketplaceId)} className="sd-input !w-auto !py-1 !text-[10.5px]" aria-label="Target marketplace">
                  {(Object.keys(MARKETPLACES) as MarketplaceId[]).map(item => <option key={item} value={item}>{item}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="block"><span className="sd-label">Selling price</span><input value={price} onChange={event => setPrice(event.target.value)} inputMode="decimal" className="sd-input mt-1 !py-1.5" /></label>
                <label className="block"><span className="sd-label">Unit cost</span><input value={cost} onChange={event => setCost(event.target.value)} inputMode="decimal" className="sd-input mt-1 !py-1.5" /></label>
                <label className="block"><span className="sd-label">Shipping cost</span><input value={shippingCost} onChange={event => setShippingCost(event.target.value)} inputMode="decimal" className="sd-input mt-1 !py-1.5" /></label>
                <label className="block"><span className="sd-label">Ad spend / order</span><input value={ads} onChange={event => setAds(event.target.value)} inputMode="decimal" className="sd-input mt-1 !py-1.5" /></label>
              </div>
              <label className="mt-2 block"><span className="sd-label">Return buffer · {returnPct}%</span>
                <input type="range" min="0" max="15" step="0.5" value={returnPct} onChange={event => setReturnBuffer(event.target.value)} className="mt-1 w-full accent-[color:var(--sd-s)]" />
              </label>

              <div className="mt-2 space-y-0.5 rounded-lg bg-slate-50 p-2 text-[10px] text-slate-600">
                <div className="flex justify-between"><span>{marketplace} referral &amp; closing fee ({fees.label})</span><span className="font-semibold">−{fmt(referral)}</span></div>
                <div className="flex justify-between"><span>Safe Dropship platform commission (2%)</span><span className="font-semibold">−{fmt(platformCommission)}</span></div>
                <div className="flex justify-between"><span>Payment processing &amp; FX fee (2.5%)</span><span className="font-semibold">−{fmt(processing)}</span></div>
                <div className="flex justify-between"><span>Return buffer ({returnPct}%)</span><span className="font-semibold">−{fmt(returns)}</span></div>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-50 py-1.5"><div className="text-[9px] uppercase text-slate-400">Net profit</div><div className={`text-sm font-bold ${netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{fmt(netProfit)}</div></div>
                <div className="rounded-lg bg-slate-50 py-1.5"><div className="text-[9px] uppercase text-slate-400">Net margin</div><div className={`text-sm font-bold ${netMargin >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{netMargin.toFixed(1)}%</div></div>
                <div className="rounded-lg bg-slate-50 py-1.5"><div className="text-[9px] uppercase text-slate-400">COGS</div><div className="text-sm font-bold">{fmt(cogs)}</div></div>
              </div>

              {netProfit < 0 && (
                <div className="mt-2 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-[10.5px] font-semibold leading-snug text-rose-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Loss Alert: You lose {fmt(Math.abs(netProfit))} per sale. Set at least {fmt(breakEven)} to profit.
                  <button onClick={() => setPrice(breakEven.toFixed(2))} className="ml-auto shrink-0 rounded bg-rose-600 px-1.5 py-0.5 text-[9px] font-bold text-white">Apply</button>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500"><Truck className="h-3.5 w-3.5" /> Shipping calculator</div>
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <select value={destination} onChange={event => setDestination(event.target.value)} className="sd-input !py-1.5">
                  {SHIP_TO.map(item => <option key={item} value={item}>{item}</option>)}
                </select>
                <div className="flex items-center gap-1 rounded-lg border border-slate-200 px-1">
                  <button onClick={() => setQty(Math.max(1, qty - 1))} className="p-1 text-slate-500 hover:text-slate-900" aria-label="Decrease quantity"><Minus className="h-3.5 w-3.5" /></button>
                  <span className="w-6 text-center text-xs font-bold">{qty}</span>
                  <button onClick={() => setQty(qty + 1)} className="p-1 text-slate-500 hover:text-slate-900" aria-label="Increase quantity"><Plus className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              <div className="mt-2 flex justify-between text-[11px]"><span className="text-slate-500">Shipping estimate ({qty} unit{qty > 1 ? 's' : ''})</span><span className="font-semibold">{fmt(shipPerUnit * qty)}</span></div>
              <div className="flex justify-between text-[11px]"><span className="text-slate-500">Landed cost</span><span className="font-semibold">{fmt(landed)}</span></div>
              <div className="flex justify-between text-[11px]"><span className="text-slate-500">Delivery estimate</span><span className="font-semibold text-emerald-600">{lane ? `${lane.days} days from ${lane.from}` : `${product.deliveryDays[0]}–{product.deliveryDays[1]} days`}</span></div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500"><Store className="h-3.5 w-3.5" /> Import to store · lands in Import List</div>
              {stores.length === 0 ? (
                <button
                  onClick={() => {
                    saveImported(selling)
                    notify(`${product.title} saved to your Import List · connect a store to push it`)
                    openStoreCenter()
                  }}
                  className="sd-btn w-full border border-amber-200 bg-amber-50 !py-1.5 !text-[10.5px] text-amber-800"
                >
                  <ShieldCheck className="h-3.5 w-3.5" /> No store connected · connect one to push
                </button>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {stores.slice(0, 3).map(store => (
                    <button key={store.platformId} onClick={() => importTo(store.name)} className="sd-btn sd-btn-ghost !px-2 !py-1.5 !text-[10.5px]">
                      {alreadyImported ? <Check className="h-3 w-3 text-emerald-600" /> : <Package className="h-3 w-3" />} {store.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <button onClick={applyAndImport} className="sd-btn sd-btn-accent w-full">
                <Package className="h-4 w-4" /> Apply Price &amp; Add to Import List
              </button>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => (stores.length > 0 ? importTo(stores[0].name) : openStoreCenter())} className="sd-btn sd-btn-ghost flex-1 !text-[10.5px]">
                  <Store className="h-3.5 w-3.5" /> {stores.length > 0 ? `Import to ${stores[0].name}` : 'Connect a store'}
                </button>
                <button onClick={addToCart} className="sd-btn sd-btn-primary flex-1 text-white" style={{ background: 'var(--sd-s)' }}>
                  <ShoppingCart className="h-4 w-4" /> Add to Cart {inCart ? `(${inCart.qty})` : ''}
                </button>
                <button onClick={toggleFavourite} className={`sd-btn ${favourite ? 'sd-btn-accent' : 'sd-btn-ghost'}`} aria-label="Toggle favourite">
                  <Heart className={`h-4 w-4 ${favourite ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
            <div className="text-center text-[10px] text-slate-400">
              Cost {product.cost > 0 ? fmt(product.cost) : 'not published'} · Your rule price {priced.price > 0 ? fmt(priced.price) : '—'} · Suggested retail {product.retail > 0 ? fmt(product.retail) : '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
