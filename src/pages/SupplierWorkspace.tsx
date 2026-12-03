import { useState } from 'react'
import {
  Factory, ShieldCheck, Plus, Package, CheckCircle2, AlertTriangle, Globe, Layers,
  Truck, DollarSign, Clock, BadgeCheck, ArrowRight, X,
} from 'lucide-react'
import {
  apiService, verificationPoints, isVerified, emptyChecks,
  type CheckKey, type Tier, type Order,
} from '../data/apiService'
import { useStore } from '../data/useStore'

const origins = [
  'China · Shenzhen', 'China · Guangzhou', 'China · Yiwu',
  'India · Jaipur', 'India · Mumbai', 'South Korea · Seoul',
  'Japan · Osaka', 'United States · Ohio', 'EU · Poland',
]

const categories = [
  'Charging & Mobile Accessories', 'Kitchen & Home', 'Wearables & Fitness',
  'Computing & Office', 'Beauty & Personal Care', 'Pet Supplies', 'Home Improvement',
]

function Head({ title, sub, right }: { title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-slate-400 mt-1 max-w-2xl">{sub}</p>
      </div>
      {right}
    </div>
  )
}

const usd = (value: number) => `$${value.toFixed(2)}`

export default function SupplierWorkspace({ section, notify }: { section: string; notify: (message: string) => void }) {
  if (section === 'sup-listings') return <Listings notify={notify} />
  if (section === 'sup-new') return <NewListing notify={notify} />
  if (section === 'sup-verify') return <Verification notify={notify} />
  if (section === 'sup-orders') return <Orders notify={notify} />
  return <Overview />
}

function Overview() {
  const { listings, rfqs, orders } = useStore()
  const verified = listings.filter(isVerified)
  const pending = listings.length - verified.length
  const openRfqs = rfqs.filter(rfq => rfq.status !== 'Shipped')
  const dropship = orders.filter(order => order.stage < 2)

  return (
    <div className="space-y-5">
      <Head
        title="Supplier & Factory Portal"
        sub="List wholesale products with tiered MOQ pricing, earn the Green Verified Blind-Safe badge, and fulfil dropship and B2B orders from one factory workspace."
      />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: 'Live Wholesale Listings', value: String(listings.length), note: `${verified.length} verified blind-safe`, icon: Package, tone: 'text-emerald-400' },
          { label: 'Awaiting Verification', value: String(pending), note: '5-point checklist incomplete', icon: AlertTriangle, tone: 'text-amber-400' },
          { label: 'Open RFQs', value: String(openRfqs.length), note: 'B2B & bulk dropship quotes', icon: Factory, tone: 'text-slateblue-500' },
          { label: 'Dispatch SLA', value: '<48h', note: 'Measured on every accepted order', icon: Clock, tone: 'text-emerald-400' },
        ].map(stat => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="glass-card rounded-xl p-5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] uppercase tracking-wide text-slate-400">{stat.label}</div>
                <Icon className={`w-4 h-4 ${stat.tone}`} />
              </div>
              <div className="text-2xl font-extrabold mt-2">{stat.value}</div>
              <div className={`text-xs mt-1.5 ${stat.tone}`}>{stat.note}</div>
            </div>
          )
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-card rounded-xl p-5">
          <div className="font-semibold flex items-center gap-2 mb-4">
            <BadgeCheck className="w-4 h-4 text-emerald-400" /> Blind-safe verification status
          </div>
          <div className="space-y-3">
            {listings.map(listing => {
              const passed = verificationPoints.filter(point => listing.checks[point.key]).length
              const ok = passed === verificationPoints.length
              return (
                <div key={listing.id} className="p-3 rounded-lg bg-navy-900/50 border border-glassborder">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-sm font-semibold">{listing.name}</div>
                    <span className={`ml-auto px-2 py-0.5 rounded-full border text-[10px] font-bold ${ok ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' : 'bg-amber-500/15 text-amber-400 border-amber-500/40'}`}>
                      {ok ? 'Green Verified Blind-Safe' : `${passed}/5 checks`}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{listing.origin} · MOQ {listing.moq} units · {listing.leadTime}</div>
                  <div className="h-1.5 rounded-full bg-navy-800 mt-2 overflow-hidden">
                    <div className={`h-full transition-all ${ok ? 'bg-emerald-400' : 'bg-amber-400'}`} style={{ width: `${(passed / 5) * 100}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold flex items-center gap-2 mb-3"><Truck className="w-4 h-4 text-maroon-500" /> Incoming order queue</div>
          <div className="space-y-2">
            {dropship.slice(0, 4).map(order => (
              <div key={order.id} className="text-xs p-2.5 rounded-lg bg-navy-900/50 border border-glassborder">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{order.id}</span>
                  <span className="text-[10px] text-slate-400">{order.store}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">{order.product}</div>
              </div>
            ))}
            {dropship.length === 0 && <div className="text-xs text-slate-400">No orders waiting — the queue is clear.</div>}
          </div>
          <div className="mt-3 text-[11px] text-emerald-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" /> Every parcel leaves with no logo, invoice or insert.
          </div>
        </div>
      </div>
    </div>
  )
}

function Listings({ notify }: { notify: (message: string) => void }) {
  const { listings } = useStore()

  const remove = (id: string) => {
    apiService.listings.remove(id)
    notify('Listing removed from the wholesale catalog')
  }

  return (
    <div className="space-y-5">
      <Head title="Wholesale Listings" sub="Tiered MOQ pricing as buyers see it. Verified listings carry the green badge on every seller search." />

      <div className="grid md:grid-cols-2 gap-4">
        {listings.map(listing => {
          const ok = isVerified(listing)
          return (
            <div key={listing.id} className="glass-card rounded-xl p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm leading-snug">{listing.name}</div>
                  <div className="text-[11px] text-slate-400 mt-1">{listing.sku} · {listing.category}</div>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-1">
                    <Globe className="w-3 h-3" /> {listing.origin} · {listing.leadTime}
                  </div>
                </div>
                <button onClick={() => remove(listing.id)} className="p-1.5 rounded-lg border border-glassborder text-slate-400 hover:text-red-300 hover:border-red-500/40" aria-label={`Remove ${listing.name}`}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className={`mt-3 flex items-start gap-2 px-2.5 py-2 rounded-lg border text-[10px] font-semibold leading-snug ${ok ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' : 'bg-amber-500/15 text-amber-400 border-amber-500/40'}`}>
                {ok ? <BadgeCheck className="w-3.5 h-3.5 mt-0.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />}
                {ok ? 'Green Verified Blind-Safe Badge' : 'Verification incomplete — badge hidden from sellers'}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {listing.tiers.map(tier => (
                  <div key={tier.minQty} className="rounded-lg bg-navy-900/60 border border-glassborder py-2">
                    <div className="text-[10px] text-slate-500">{tier.minQty}+ units</div>
                    <div className="text-sm font-bold">{usd(tier.price)}</div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1"><Layers className="w-3 h-3" /> MOQ {listing.moq} units</span>
                <span className="flex items-center gap-1"><DollarSign className="w-3 h-3 text-emerald-400" /> Base {usd(listing.baseCost)}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function NewListing({ notify }: { notify: (message: string) => void }) {
  const [name, setName] = useState('')
  const [sku, setSku] = useState('')
  const [origin, setOrigin] = useState(origins[0])
  const [category, setCategory] = useState(categories[0])
  const [baseCost, setBaseCost] = useState('6.00')
  const [moq, setMoq] = useState('50')
  const [leadTime, setLeadTime] = useState('3–5 days')
  const [tiers, setTiers] = useState<Tier[]>([
    { minQty: 50, price: 6 },
    { minQty: 500, price: 5.52 },
    { minQty: 2000, price: 4.86 },
  ])
  const [checks, setChecks] = useState<Record<CheckKey, boolean>>(emptyChecks())

  const allChecked = verificationPoints.every(point => checks[point.key])

  const changeCost = (value: string) => {
    setBaseCost(value)
    const cost = Number(value) || 0
    setTiers(current => current.map((tier, index) => ({
      ...tier,
      price: Number((cost * [1, 0.92, 0.81][index]).toFixed(2)),
    })))
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim() || !sku.trim()) {
      notify('Add a product name and SKU to publish the listing')
      return
    }
    const listing = apiService.listings.create({
      name: name.trim(),
      sku: sku.trim().toUpperCase(),
      origin,
      category,
      baseCost: Number(baseCost) || 0,
      moq: Number(moq) || 1,
      leadTime,
      tiers,
      checks,
    })
    notify(isVerified(listing)
      ? `${listing.sku} live with the Green Verified Blind-Safe badge`
      : `${listing.sku} listed · 5-point verification pending`)
    setName('')
    setSku('')
    setChecks(emptyChecks())
  }

  return (
    <div className="space-y-5">
      <Head title="List a New Wholesale Product" sub="Set tiered MOQ pricing, then clear the 5-point automated verification to publish with the Green Verified Blind-Safe badge." />

      <form onSubmit={submit} className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 glass-card rounded-xl p-5 space-y-4">
          <div className="font-semibold flex items-center gap-2"><Plus className="w-4 h-4 text-maroon-500" /> Product & pricing</div>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-[10px] uppercase tracking-wide text-slate-500">Product name
              <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Bamboo Desk Organiser" className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-600" />
            </label>
            <label className="text-[10px] uppercase tracking-wide text-slate-500">Factory SKU
              <input value={sku} onChange={e => setSku(e.target.value)} placeholder="ORG-BAMBOO-01" className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-600" />
            </label>
            <label className="text-[10px] uppercase tracking-wide text-slate-500">Factory origin
              <select value={origin} onChange={e => setOrigin(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm text-white outline-none">
                {origins.map(value => <option key={value} className="bg-navy-900">{value}</option>)}
              </select>
            </label>
            <label className="text-[10px] uppercase tracking-wide text-slate-500">Category
              <select value={category} onChange={e => setCategory(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm text-white outline-none">
                {categories.map(value => <option key={value} className="bg-navy-900">{value}</option>)}
              </select>
            </label>
            <label className="text-[10px] uppercase tracking-wide text-slate-500">Base unit cost ($)
              <input value={baseCost} onChange={e => changeCost(e.target.value)} inputMode="decimal" className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
            </label>
            <label className="text-[10px] uppercase tracking-wide text-slate-500">Minimum order quantity
              <input value={moq} onChange={e => setMoq(e.target.value)} inputMode="numeric" className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
            </label>
            <label className="sm:col-span-2 text-[10px] uppercase tracking-wide text-slate-500">Dispatch window to the SafeDropship hub
              <input value={leadTime} onChange={e => setLeadTime(e.target.value)} placeholder="3–5 days" className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-600" />
            </label>
          </div>

          <div className="pt-2">
            <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-2">Tiered MOQ pricing</div>
            <div className="grid sm:grid-cols-3 gap-3">
              {tiers.map((tier, index) => (
                <div key={index} className="rounded-xl border border-glassborder bg-navy-900/50 p-3 space-y-2">
                  <div className="text-[10px] text-slate-500">Tier {index + 1}</div>
                  <label className="block text-[10px] text-slate-400">From qty
                    <input
                      value={tier.minQty}
                      onChange={e => setTiers(current => current.map((row, i) => i === index ? { ...row, minQty: Number(e.target.value) || 0 } : row))}
                      inputMode="numeric"
                      className="mt-1 w-full px-2.5 py-2 rounded-lg bg-navy-950/70 border border-glassborder text-xs outline-none"
                    />
                  </label>
                  <label className="block text-[10px] text-slate-400">Unit price ($)
                    <input
                      value={tier.price}
                      onChange={e => setTiers(current => current.map((row, i) => i === index ? { ...row, price: Number(e.target.value) || 0 } : row))}
                      inputMode="decimal"
                      className="mt-1 w-full px-2.5 py-2 rounded-lg bg-navy-950/70 border border-glassborder text-xs outline-none"
                    />
                  </label>
                </div>
              ))}
            </div>
            <div className="text-[10px] text-slate-500 mt-2">Buyers see the saving against tier 1 in the RFQ hub; SafeDropship never republishes your factory identity.</div>
          </div>
        </div>

        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold flex items-center gap-2 mb-3"><ShieldCheck className="w-4 h-4 text-emerald-400" /> 5-point automated verification</div>
          <div className="space-y-2">
            {verificationPoints.map(point => (
              <label key={point.key} className={`flex gap-2.5 p-3 rounded-lg border cursor-pointer transition ${checks[point.key] ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-navy-900/50 border-glassborder hover:border-slate-500/50'}`}>
                <input
                  type="checkbox"
                  checked={checks[point.key]}
                  onChange={e => setChecks(current => ({ ...current, [point.key]: e.target.checked }))}
                  className="mt-0.5 accent-emerald-500"
                />
                <div>
                  <div className="text-xs font-semibold">{point.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{point.detail}</div>
                </div>
              </label>
            ))}
          </div>

          <div className={`mt-3 flex items-start gap-2 px-3 py-2.5 rounded-lg border text-[11px] font-semibold ${allChecked ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' : 'bg-amber-500/15 text-amber-400 border-amber-500/40'}`}>
            {allChecked ? <BadgeCheck className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
            {allChecked ? 'Publishes with the Green Verified Blind-Safe Badge' : `${verificationPoints.filter(p => checks[p.key]).length}/5 cleared — badge stays hidden`}
          </div>

          <button type="submit" className="mt-3 w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold flex items-center justify-center gap-2">
            <Package className="w-4 h-4" /> Publish wholesale listing
          </button>
          <div className="mt-2 text-[10px] text-slate-500 leading-relaxed">
            Automated checks re-run hourly. Loss of a check removes the badge from every seller search instantly.
          </div>
        </div>
      </form>
    </div>
  )
}

function Verification({ notify }: { notify: (message: string) => void }) {
  const { listings } = useStore()
  const [selectedId, setSelectedId] = useState(listings[0]?.id ?? '')
  const listing = listings.find(item => item.id === selectedId) ?? listings[0]

  if (!listing) {
    return (
      <div className="space-y-5">
        <Head title="5-Point Verification" sub="Add a wholesale listing to start the blind-safe verification." />
      </div>
    )
  }

  const passed = verificationPoints.filter(point => listing.checks[point.key]).length
  const verified = passed === verificationPoints.length

  return (
    <div className="space-y-5">
      <Head title="5-Point Blind-Safe Verification" sub="Clear all five checks to earn the Green Verified Blind-Safe Badge on every listing and seller search." />

      <div className="flex flex-wrap gap-2">
        {listings.map(item => (
          <button
            key={item.id}
            onClick={() => setSelectedId(item.id)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold border transition ${item.id === listing.id ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}
          >
            {item.sku} · {isVerified(item) ? 'Verified' : 'Pending'}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 glass-card rounded-xl p-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="font-semibold">{listing.name}</div>
            <span className={`ml-auto px-2.5 py-1 rounded-full border text-[10px] font-bold ${verified ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' : 'bg-amber-500/15 text-amber-400 border-amber-500/40'}`}>
              {verified ? 'Green Verified Blind-Safe' : `${passed}/5 cleared`}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">{listing.origin} · {listing.sku} · MOQ {listing.moq}</div>

          <div className="mt-4 space-y-2">
            {verificationPoints.map(point => (
              <div key={point.key} className={`flex items-start gap-3 p-3 rounded-lg border transition ${listing.checks[point.key] ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-navy-900/50 border-glassborder'}`}>
                {listing.checks[point.key]
                  ? <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                  : <AlertTriangle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />}
                <div className="flex-1">
                  <div className="text-sm font-semibold">{point.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{point.detail}</div>
                </div>
                <button
                  onClick={() => {
                    apiService.listings.setCheck(listing.id, point.key, !listing.checks[point.key])
                    notify(`${point.label} ${listing.checks[point.key] ? 'revoked' : 'cleared'} for ${listing.sku}`)
                  }}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold border shrink-0 ${listing.checks[point.key] ? 'border-glassborder text-slate-300 hover:bg-white/5' : 'maroon-btn text-white border-transparent'}`}
                >
                  {listing.checks[point.key] ? 'Revoke' : 'Clear check'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-xl p-5 text-center">
          <div className={`mx-auto w-16 h-16 rounded-full flex items-center justify-center ${verified ? 'bg-emerald-500/15 border border-emerald-500/40' : 'bg-navy-900/60 border border-glassborder'}`}>
            <BadgeCheck className={`w-8 h-8 ${verified ? 'text-emerald-400' : 'text-slate-500'}`} />
          </div>
          <div className="mt-3 text-sm font-semibold">{verified ? 'Green Verified Blind-Safe Badge' : 'Badge locked'}</div>
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
            {verified
              ? 'Sellers see the badge on your listing, your RFQ quotes and every parcel label you generate.'
              : 'The badge appears only when all five checks pass. Buyers see an unverified supplier until then.'}
          </p>
          <div className="h-1.5 rounded-full bg-navy-800 mt-4 overflow-hidden">
            <div className={`h-full transition-all ${verified ? 'bg-emerald-400' : 'bg-amber-400'}`} style={{ width: `${(passed / 5) * 100}%` }} />
          </div>
          <button onClick={() => notify('Automated 5-point check re-ran · results updated')} className="mt-4 w-full py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5 transition">
            Re-run automated check
          </button>
        </div>
      </div>
    </div>
  )
}

function Orders({ notify }: { notify: (message: string) => void }) {
  const { orders, rfqs } = useStore()
  const queue = orders.filter(order => order.stage < 2)

  const dispatch = (order: Order) => {
    const tracking = `YT${Math.floor(Math.random() * 9_000_000_000 + 1_000_000_000)}`
    apiService.orders.dispatch(order.id, tracking)
    notify(`${order.id} dispatched · ${tracking} · blind-safe packaging confirmed`)
  }

  const advanceRfq = (id: string, status: 'Quote Sent' | 'Escrow Secured' | 'In Production' | 'Shipped') => {
    apiService.rfqs.setStatus(id, status)
    notify(`${id} moved to ${status}`)
  }

  return (
    <div className="space-y-5">
      <Head title="Dropship & B2B Order Desk" sub="Accept dropship orders, dispatch under the 48-hour SLA, and answer wholesale RFQs with escrow protection." />

      <div className="glass-card rounded-xl overflow-x-auto">
        <div className="p-4 font-semibold border-b border-glassborder flex items-center gap-2">
          <Truck className="w-4 h-4 text-maroon-500" /> Incoming dropship orders ({queue.length})
        </div>
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="text-left text-slate-400 bg-navy-900/40">
              <th className="p-4">Order</th><th className="p-4">Buyer</th><th className="p-4">Product</th>
              <th className="p-4">Qty</th><th className="p-4">Blind Packaging</th><th className="p-4">Action</th>
            </tr>
          </thead>
          <tbody>
            {queue.map(order => (
              <tr key={order.id} className="border-t border-glassborder">
                <td className="p-4 font-semibold">{order.id}<div className="text-[10px] text-slate-500 font-normal">{order.store}</div></td>
                <td className="p-4 text-xs">{order.customer}</td>
                <td className="p-4 text-xs max-w-[220px]">{order.product}</td>
                <td className="p-4">{order.qty}</td>
                <td className="p-4">
                  <span className="flex items-center gap-1 w-fit text-[10px] font-bold text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30">
                    <ShieldCheck className="w-3 h-3" /> No logo / invoice
                  </span>
                </td>
                <td className="p-4">
                  {order.tracking !== '—'
                    ? <span className="text-[11px] text-emerald-400 font-semibold">{order.tracking} · dispatched</span>
                    : <button onClick={() => dispatch(order)} className="px-3 py-1.5 rounded-lg maroon-btn text-white text-[10px] font-bold">Dispatch + tracking</button>}
                </td>
              </tr>
            ))}
            {queue.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-xs text-slate-400">No open dropship orders in the queue.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold flex items-center gap-2 mb-3"><Factory className="w-4 h-4 text-maroon-500" /> B2B & bulk RFQs</div>
        <div className="space-y-2">
          {rfqs.map(rfq => (
            <div key={rfq.id} className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-navy-900/50 border border-glassborder">
              <div className="flex-1 min-w-[220px]">
                <div className="text-sm font-semibold">{rfq.product}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {rfq.id} · {rfq.buyer} · Qty {rfq.qty.toLocaleString()} · {usd(rfq.unitPrice)}/unit · {rfq.oem ? 'OEM packaging' : 'Standard packaging'}
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${rfq.status === 'Awaiting Quote' ? 'bg-amber-500/15 text-amber-400 border border-amber-500/40' : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40'}`}>
                {rfq.status}
              </span>
              {rfq.status === 'Awaiting Quote' && (
                <button onClick={() => advanceRfq(rfq.id, 'Quote Sent')} className="px-3 py-1.5 rounded-lg maroon-btn text-white text-[10px] font-bold flex items-center gap-1">
                  Send quote <ArrowRight className="w-3 h-3" />
                </button>
              )}
              {rfq.status === 'Quote Sent' && (
                <button onClick={() => advanceRfq(rfq.id, 'Escrow Secured')} className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
                  Confirm escrow
                </button>
              )}
              {rfq.status === 'In Production' && (
                <button onClick={() => advanceRfq(rfq.id, 'Shipped')} className="px-3 py-1.5 rounded-lg border border-glassborder text-slate-200 text-[10px] font-bold">
                  Mark shipped
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
