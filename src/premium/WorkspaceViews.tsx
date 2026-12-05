import { useState } from 'react'
import {
  BadgeCheck, Boxes, Check, CheckCircle2, ClipboardList, Clock, Crown, Handshake, Heart,
  History, Layers, Package, PackageCheck, Paintbrush, Play, Plus, Scale, Send, ShieldCheck,
  ShoppingCart, Star, Store, Ticket as TicketIcon, Trash2, Truck, Wallet,
} from 'lucide-react'
import { usePremium } from './context'
import { apiService } from '../data/apiService'
import { useStore } from '../data/useStore'
import { KEYS, useStored, type CartLine, type ImportedProduct } from './store'
import { productById, marginPercent, products } from './catalog'
import { PREMIUM_APPS, appById, isStorePlatform } from './appStore'
import { useStoreConnections } from './storeConnections'

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

const input = 'sd-input'

function Head({ title, sub, right }: { title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
        <p className="mt-0.5 max-w-3xl text-[11.5px] leading-relaxed text-slate-500">{sub}</p>
      </div>
      {right}
    </div>
  )
}

function Empty({ title, sub, action }: { title: string; sub: string; action?: React.ReactNode }) {
  return (
    <div className="sd-card flex flex-col items-center gap-2 p-10 text-center">
      <Package className="h-7 w-7 text-slate-300" />
      <div className="text-sm font-bold text-slate-700">{title}</div>
      <p className="max-w-md text-[11px] text-slate-500">{sub}</p>
      {action}
    </div>
  )
}

function useActivity() {
  const [activity, setActivity] = useStored<{ id: string; label: string; at: string }[]>(KEYS.activity, [])
  const log = (label: string) => setActivity(current => [{ id: `act-${Date.now()}`, label, at: new Date().toISOString() }, ...current].slice(0, 40))
  return { activity, log }
}

/* ------------------------------------------------------------------ */
/* Sourcing                                                            */
/* ------------------------------------------------------------------ */

const FACTORIES = [
  { name: 'Shenzhen VoltTech Electronics', hub: '1688 · Shenzhen', category: 'Consumer Electronics', moq: 20, lead: '2–4 days', rating: 4.9, orders: '38,400', years: 9 },
  { name: 'Yiwu HomeEase Manufacturing', hub: 'CJ · Yiwu', category: 'Home & Garden', moq: 30, lead: '3–5 days', rating: 4.7, orders: '21,900', years: 6 },
  { name: 'Guangzhou FitLine Wearables', hub: 'Taobao · Guangzhou', category: 'Wearables', moq: 50, lead: '4–6 days', rating: 4.2, orders: '12,600', years: 4 },
  { name: 'Tiruppur Knit Cluster', hub: 'Direct · Tiruppur', category: "Men's Clothing", moq: 100, lead: '5–7 days', rating: 4.6, orders: '9,300', years: 5 },
  { name: 'Seoul K-Beauty Labs', hub: 'Alibaba · Seoul', category: 'Health & Beauty', moq: 40, lead: '4–6 days', rating: 4.8, orders: '15,100', years: 7 },
  { name: 'Ningbo Bag & Shoe Works', hub: '1688 · Ningbo', category: 'Bags & Shoes', moq: 25, lead: '3–6 days', rating: 4.5, orders: '18,700', years: 10 },
]

export function FactoriesView() {
  const { notify } = usePremium()
  const { log } = useActivity()
  const [query, setQuery] = useState('')
  const shown = FACTORIES.filter(factory => `${factory.name} ${factory.category} ${factory.hub}`.toLowerCase().includes(query.toLowerCase()))
  return (
    <div>
      <Head title="Factories & Verified Suppliers" sub="12,000+ audited factories across China, India, Korea and Turkey. Every partner signs the blind-packaging agreement and passes a five-point audit." />
      <div className="mb-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 sm:max-w-sm">
        <Layers className="h-4 w-4 text-slate-400" />
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search factory, category or hub" className="flex-1 bg-transparent text-xs text-slate-800 outline-none" />
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map(factory => (
          <div key={factory.name} className="sd-card flex flex-col p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[12.5px] font-bold leading-snug text-slate-900">{factory.name}</div>
                <div className="text-[10px] text-slate-500">{factory.hub} · {factory.category}</div>
              </div>
              <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-700"><ShieldCheck className="h-2.5 w-2.5" /> BLIND-SAFE</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-[10px]">
              <div><div className="text-slate-400">Rating</div><div className="flex items-center gap-1 font-bold text-slate-800"><Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />{factory.rating}</div></div>
              <div><div className="text-slate-400">Orders</div><div className="font-bold text-slate-800">{factory.orders}</div></div>
              <div><div className="text-slate-400">MOQ</div><div className="font-bold text-slate-800">{factory.moq} pcs</div></div>
            </div>
            <div className="mt-2 flex items-center gap-3 text-[9.5px] text-slate-500">
              <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{factory.lead}</span>
              <span className="flex items-center gap-1"><BadgeCheck className="h-3 w-3 text-emerald-500" />{factory.years} yrs verified</span>
            </div>
            <button
              onClick={() => { log(`RFQ sent to ${factory.name}`); notify(`RFQ sent to ${factory.name} · response under 4h`) }}
              className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
            >
              <Send className="h-3.5 w-3.5" /> Request quote · MOQ {factory.moq}
            </button>
          </div>
        ))}
      </div>
      {shown.length === 0 && <Empty title="No factory matches that search" sub="Try a category such as electronics, home, apparel or beauty." />}
    </div>
  )
}

const BRANDS = [
  { name: 'VoltTech', niche: 'Charging & power', region: 'China · global', skus: 214, royalty: '6%', moq: 50 },
  { name: 'HomeEase', niche: 'Kitchen & storage', region: 'China · EU', skus: 388, royalty: '5%', moq: 30 },
  { name: 'K-Beauty Lab', niche: 'Skincare', region: 'South Korea', skus: 96, royalty: '8%', moq: 40 },
  { name: 'Nordic Nest', niche: 'Home decor', region: 'Germany', skus: 142, royalty: '7%', moq: 25 },
  { name: 'TrailForge', niche: 'Outdoor gear', region: 'USA', skus: 178, royalty: '6%', moq: 60 },
  { name: 'Sakura Home', niche: 'Small appliances', region: 'Japan', skus: 84, royalty: '9%', moq: 20 },
]

export function BrandsView() {
  const { notify } = usePremium()
  const { log } = useActivity()
  return (
    <div>
      <Head title="Brands & Private Label" sub="License a ready brand or launch your own with ODM tooling, packaging design and blind-labelled cartons."
        right={<button onClick={() => { log('Private label brief started'); notify('Private label brief started · design team notified') }} className="sd-btn sd-btn-primary text-white" style={{ background: 'var(--sd-s)' }}>Start private label brief</button>} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {BRANDS.map(brand => (
          <div key={brand.name} className="sd-card flex flex-col p-3.5">
            <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg text-[10px] font-bold text-white" style={{ background: 'var(--sd-s)' }}>{brand.name.slice(0, 2).toUpperCase()}</span>
            <div className="text-[12.5px] font-bold text-slate-900">{brand.name}</div>
            <div className="text-[10px] text-slate-500">{brand.niche} · {brand.region}</div>
            <div className="mt-2 space-y-1 text-[10px]">
              <div className="flex justify-between"><span className="text-slate-400">SKUs</span><span className="font-semibold">{brand.skus}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Royalty</span><span className="font-semibold">{brand.royalty}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">MOQ</span><span className="font-semibold">{brand.moq} pcs</span></div>
            </div>
            <button onClick={() => { log(`${brand.name} licence requested`); notify(`${brand.name} licence request sent`) }} className="sd-btn sd-btn-ghost mt-3 w-full">Request licence</button>
          </div>
        ))}
      </div>
    </div>
  )
}

type Rfq = { id: string; product: string; qty: string; target: string; oem: boolean; at: string }

export function SourcingView() {
  const { notify } = usePremium()
  const [rfqs, setRfqs] = useStored<Rfq[]>('safedropship.premium.rfqs', [])
  const [product, setProduct] = useState('')
  const [qty, setQty] = useState('1000')
  const [target, setTarget] = useState('')
  const [oem, setOem] = useState(true)

  const submit = () => {
    if (!product.trim()) { notify('Enter the product you need sourced'); return }
    setRfqs(current => [{ id: `RFQ-${Date.now().toString(36).toUpperCase()}`, product: product.trim(), qty, target: target || '—', oem, at: new Date().toISOString() }, ...current])
    setProduct(''); setTarget('')
    notify('RFQ submitted · escrow protected · reply within 4h')
  }

  return (
    <div>
      <Head title="Sourcing Requests & Escrow RFQ" sub="Send a custom sourcing brief to verified factories. Escrow releases only after delivery and tracking confirmation." />
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="sd-card p-4">
          <div className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900"><Layers className="h-4 w-4" /> Create Request For Quote</div>
          <div className="space-y-2.5">
            <label className="block"><span className="sd-label">Product / custom requirement</span><input value={product} onChange={event => setProduct(event.target.value)} placeholder="Private-label blender 400ml" className={`${input} mt-1`} /></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="sd-label">Quantity</span><input value={qty} onChange={event => setQty(event.target.value)} className={`${input} mt-1`} /></label>
              <label className="block"><span className="sd-label">Target unit price ($)</span><input value={target} onChange={event => setTarget(event.target.value)} placeholder="4.80" className={`${input} mt-1`} /></label>
            </div>
            <label className="flex items-center gap-2 text-[11px] text-slate-600"><input type="checkbox" checked={oem} onChange={event => setOem(event.target.checked)} className="accent-[color:var(--sd-s)]" /> Request custom OEM / private-label packaging</label>
            <div className="flex items-center gap-1.5 text-[10px] text-emerald-600"><ShieldCheck className="h-3.5 w-3.5" /> Escrow payment protection included on every RFQ</div>
            <button onClick={submit} className="sd-btn sd-btn-primary w-full text-white" style={{ background: 'var(--sd-s)' }}><Send className="h-3.5 w-3.5" /> Submit RFQ with Escrow</button>
          </div>
        </div>
        <div className="sd-card p-4">
          <div className="mb-2 text-sm font-bold text-slate-900">Tiered factory pricing</div>
          <table className="w-full text-[11px]">
            <thead><tr className="text-left text-slate-400"><th className="py-1.5">Quantity</th><th className="py-1.5">Unit price</th><th className="py-1.5">Savings</th></tr></thead>
            <tbody>
              {[['100 – 499', '$6.20', '—'], ['500 – 1,999', '$5.40', '13%'], ['2,000 – 9,999', '$4.80', '23%'], ['10,000+', '$4.10', '34%']].map(row => (
                <tr key={row[0]} className="border-t border-slate-100"><td className="py-1.5">{row[0]}</td><td className="py-1.5 font-semibold">{row[1]}</td><td className="py-1.5 text-emerald-600">{row[2]}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-500"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Funds held in escrow until delivery is confirmed.</div>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {rfqs.length === 0 && <Empty title="No sourcing requests yet" sub="Your first RFQ will appear here with factory replies, samples and escrow status." />}
        {rfqs.map(rfq => (
          <div key={rfq.id} className="sd-card flex flex-wrap items-center gap-3 p-3">
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-bold text-slate-900">{rfq.product}</div>
              <div className="text-[10px] text-slate-500">{rfq.id} · Qty {rfq.qty} · Target ${rfq.target} · {rfq.oem ? 'OEM packaging' : 'Standard packaging'}</div>
            </div>
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-700">Awaiting factory quote</span>
            <button onClick={() => { setRfqs(current => current.filter(item => item.id !== rfq.id)); notify('RFQ withdrawn') }} className="text-slate-400 hover:text-rose-600" aria-label="Withdraw RFQ"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
      </div>
    </div>
  )
}

export function StoresView() {
  const { notify, openStoreCenter } = usePremium()
  const { stores, disconnect, markSynced } = useStoreConnections()
  const platforms = PREMIUM_APPS.filter(isStorePlatform)
  return (
    <div>
      <Head
        title="Stores & Sales Channels"
        sub="Connect marketplaces and storefronts. Safe Dropship never stores supplier keys; store tokens stay on our servers and are revoked the moment you disconnect."
        right={<button onClick={() => openStoreCenter()} className="sd-btn sd-btn-primary text-white" style={{ background: 'var(--sd-s)' }}><Store className="h-3.5 w-3.5" /> Connect Store</button>}
      />
      <div className="mb-3 flex flex-wrap gap-2 text-[10.5px]">
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">{stores.length} connected</span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600">{platforms.length - stores.length} available</span>
      </div>

      {stores.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Connected Stores</h2>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {stores.map(store => (
              <div key={store.platformId} className="sd-card p-3.5 ring-1 ring-emerald-200">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: appById(store.platformId)?.color ?? 'var(--sd-s)' }}>
                    <Store className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-bold text-slate-900">{store.name}</div>
                    <div className="truncate text-[9.5px] text-slate-500">{appById(store.platformId)?.name ?? store.platformId} · {store.region} · {store.url}</div>
                  </div>
                  <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Connected</span>
                </div>
                <div className="mt-3 flex gap-1.5">
                  <button onClick={() => { markSynced(store.platformId); notify(`${store.name} synced · 12 products queued`) }} className="sd-btn sd-btn-ghost flex-1 !py-1.5 !text-[10px]">Sync Products</button>
                  <button onClick={() => { disconnect(store.platformId); notify(`${store.name} disconnected`) }} className="sd-btn sd-btn-ghost !py-1.5 !text-[10px] text-rose-600">Disconnect</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <h2 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-500">All platforms</h2>
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {platforms.map(platform => {
          const linked = stores.some(store => store.platformId === platform.id)
          return (
            <div key={platform.id} className={`sd-card flex flex-col p-3.5 ${linked ? 'ring-1 ring-emerald-200' : ''}`}>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold text-white" style={{ background: platform.color }}>{platform.initial}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-bold text-slate-900">{platform.name}</div>
                  <div className="truncate text-[9.5px] text-slate-500">{linked ? 'Connected · ready for 1-click import' : platform.group}</div>
                </div>
                <span className={`h-2 w-2 shrink-0 rounded-full ${linked ? 'bg-emerald-500' : 'bg-slate-300'}`} />
              </div>
              <button
                onClick={() => openStoreCenter(platform.id)}
                className={`sd-btn mt-3 w-full ${linked ? 'sd-btn-ghost' : 'sd-btn-primary text-white'}`}
                style={linked ? undefined : { background: 'var(--sd-s)' }}
              >
                {linked ? 'Manage connection' : 'Connect Store'}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Community                                                           */
/* ------------------------------------------------------------------ */

const PEOPLE: Record<string, { name: string; title: string; bio: string; tags: string[]; price: string }[]> = {
  agents: [
    { name: 'Lina Zhou', title: 'Senior Sourcing Agent', bio: 'Nine years negotiating 1688 factory pricing for home and beauty brands.', tags: ['Quality Audit', 'Order Management'], price: 'Free' },
    { name: 'Arjun Mehta', title: 'Mid-Level Sourcing Agent', bio: 'Private-label apparel supply chains with verified Tiruppur mills.', tags: ['Private Label', 'Negotiation'], price: '$500.00' },
    { name: 'Sofia Rossi', title: 'Senior Sourcing Agent', bio: 'EU customs and packaging compliance, CE documents and blind repack audits.', tags: ['EU Compliance', 'Custom Packaging'], price: '$500.00' },
    { name: 'Kenji Sato', title: 'Mid-Level Sourcing Agent', bio: 'Japan market entry, small appliance sourcing and JCT documentation.', tags: ['Japan Market', 'Fulfillment'], price: '$320.00' },
  ],
  mentors: [
    { name: 'Maya Okafor', title: '8-figure Shopify mentor', bio: 'Scaled three beauty brands past $10M using blind-shipped bundles.', tags: ['Scaling', 'Paid Ads'], price: 'Elite only' },
    { name: 'Daniel Kim', title: 'Amazon compliance mentor', bio: 'Account reinstatement and policy-safe listing reviews.', tags: ['Compliance', 'Amazon'], price: 'Prime' },
    { name: 'Priya Shah', title: 'Sourcing mentor', bio: 'Factory negotiation and quality control systems for apparel.', tags: ['Sourcing', 'QC'], price: 'Free' },
  ],
  elites: [
    { name: 'Elite Circle · Home', title: 'Top 1% home-goods sellers', bio: 'Private deal flow, early supplier drops and group buying power.', tags: ['Group Buying', 'Deal Flow'], price: 'Invite' },
    { name: 'Elite Circle · Beauty', title: 'Top beauty operators', bio: 'Weekly teardown of winning creatives and supplier swaps.', tags: ['Creatives', 'Sourcing'], price: 'Invite' },
    { name: 'Elite Circle · Electronics', title: 'Gadget scaling group', bio: 'Certification help, battery shipping lanes and margin benchmarks.', tags: ['Certification', 'Logistics'], price: 'Invite' },
  ],
}

export function CommunityView({ kind }: { kind: 'agents' | 'mentors' | 'elites' }) {
  const { notify, openInfo } = usePremium()
  const [following, setFollowing] = useStored<string[]>(KEYS.following, [])
  const [, setTickets] = useStored<{ id: string; subject: string; category: string; message: string; status: string; at: string }[]>(KEYS.tickets, [])
  const people = PEOPLE[kind]
  const titles = { agents: 'Sourcing Agents', mentors: 'Mentors', elites: 'Elite Circles' }

  const follow = (name: string) => {
    setFollowing(current => current.includes(name) ? current.filter(item => item !== name) : [name, ...current])
    notify(following.includes(name) ? `Unfollowed ${name}` : `Following ${name}`)
  }

  return (
    <div>
      <Head title={titles[kind]} sub={kind === 'agents' ? 'Dedicated sourcing agents who negotiate factory pricing, audit quality and manage orders for you.' : kind === 'mentors' ? 'Operators who have scaled real stores and coach you through compliance, ads and sourcing.' : 'Private circles for top-performing sellers: early drops, group buying and creative teardowns.'} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {people.map(person => (
          <div key={person.name} className="sd-card flex flex-col p-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: 'var(--sd-p)' }}>{person.name.split(' ').map(part => part[0]).join('')}</span>
              <div className="min-w-0">
                <div className="truncate text-[12px] font-bold text-slate-900">{person.name}</div>
                <div className="text-[9.5px] text-slate-500">{person.title}</div>
              </div>
              <span className="ml-auto rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">{person.price}</span>
            </div>
            <p className="mt-2 flex-1 text-[10.5px] leading-relaxed text-slate-500">{person.bio}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {person.tags.map(tag => <span key={tag} className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[8.5px] font-semibold text-slate-600">{tag}</span>)}
            </div>
            <div className="mt-3 flex gap-1.5">
              <button onClick={() => follow(person.name)} className={`sd-btn flex-1 ${following.includes(person.name) ? 'sd-btn-accent' : 'sd-btn-ghost'}`}>
                {following.includes(person.name) ? <><Check className="h-3.5 w-3.5" /> Following</> : <><Plus className="h-3.5 w-3.5" /> Follow</>}
              </button>
              <button
                onClick={() => {
                  setTickets(current => [{ id: `TK-${Date.now().toString(36).toUpperCase()}`, subject: `Introduction request · ${person.name}`, category: titles[kind], message: `I would like an introduction to ${person.name}.`, status: 'Open', at: new Date().toISOString() }, ...current])
                  openInfo('Introduction requested', [`Your request to connect with ${person.name} was sent.`, 'Expect a reply in your Ticket centre within one business day.'])
                }}
                className="sd-btn sd-btn-primary flex-1 text-white" style={{ background: 'var(--sd-s)' }}
              >
                <Handshake className="h-3.5 w-3.5" /> Connect
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* My Products                                                         */
/* ------------------------------------------------------------------ */

export function MyProductsView() {
  const { go, fmt } = usePremium()
  const [imported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [favourites] = useStored<string[]>(KEYS.favourites, [])
  const [cart] = useStored<CartLine[]>(KEYS.cart, [])
  const [apps] = useStored<string[]>(KEYS.apps, [])
  const cards = [
    { title: 'Favorite Products', value: favourites.length, note: 'Saved from the trending feed', icon: Heart, target: 'favorites', tone: '#DC2626' },
    { title: 'Store Products', value: imported.length, note: 'Imported to Amazon / Shopify / eBay', icon: Store, target: 'store-products', tone: '#059669' },
    { title: 'My Inventory', value: imported.length, note: 'Stock and restock alerts', icon: Boxes, target: 'inventory', tone: '#2563EB' },
    { title: 'Packaging', value: 'Blind-safe', note: 'Neutral cartons, no invoices', icon: Package, target: 'packaging', tone: '#7C3AED' },
    { title: 'Customization', value: 'Brand kit', note: 'Store name, tagline and inserts', icon: Paintbrush, target: 'customization', tone: '#D97706' },
    { title: 'Cart & Checkout', value: `${cart.reduce((sum, line) => sum + line.qty, 0)} units`, note: 'Basket ready for blind dispatch', icon: ShoppingCart, target: 'cart', tone: '#0EA5E9' },
    { title: 'Installed Apps', value: apps.length, note: 'Connected marketplaces and tools', icon: PackageCheck, target: 'install-app', tone: '#0891B2' },
    { title: 'Sourcing Agents', value: '4', note: 'Dedicated negotiation and QC', icon: Handshake, target: 'agents', tone: '#4F46E5' },
  ]
  return (
    <div>
      <Head title="My Products" sub="Everything you have sourced, favourited or imported — with live cost, margin and channel state." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(card => {
          const Icon = card.icon
          return (
            <button key={card.title} onClick={() => go(card.target)} className="sd-card sd-card-hover p-3.5 text-left">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: card.tone }}><Icon className="h-4 w-4" /></span>
              <div className="mt-2 text-sm font-extrabold text-slate-900">{card.value}</div>
              <div className="text-[11px] font-semibold text-slate-700">{card.title}</div>
              <div className="text-[9.5px] text-slate-500">{card.note}</div>
            </button>
          )
        })}
      </div>
      {imported.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">Recently imported</div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {imported.slice(0, 4).map(item => (
              <div key={item.id} className="sd-card flex items-center gap-2 p-2">
                <img src={item.image} alt={item.title} className="h-10 w-10 rounded-lg object-cover" />
                <div className="min-w-0"><div className="truncate text-[10.5px] font-semibold text-slate-800">{item.title}</div><div className="text-[9px] text-slate-500">{fmt(item.retail)} · {item.sku}</div></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function FavoritesView() {
  const { openProduct } = usePremium()
  const [favourites, setFavourites] = useStored<string[]>(KEYS.favourites, [])
  const list = favourites.map(productById).filter((product): product is NonNullable<typeof product> => Boolean(product))
  return (
    <div>
      <Head title="Favorite Products" sub="Products you saved from the trending feed. Open any card for profit, shipping and one-click import." />
      {list.length === 0 ? <Empty title="No favourites yet" sub="Tap the heart on any product to save it here across devices." /> : (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
          {list.map(product => (
            <div key={product.id} className="sd-card group flex flex-col overflow-hidden">
              <button onClick={() => openProduct(product)} className="text-left">
                <img src={product.image} alt={product.title} className="h-32 w-full object-cover" />
                <div className="p-2">
                  <div className="line-clamp-2 text-[11px] font-semibold text-slate-900">{product.title}</div>
                  <div className="mt-1 text-[10px] text-slate-500">{product.supplier} · {marginPercent(product)}% margin</div>
                </div>
              </button>
              <button onClick={() => setFavourites(current => current.filter(id => id !== product.id))} className="border-t border-slate-100 py-1.5 text-[9.5px] font-bold text-rose-600 hover:bg-rose-50">Remove</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function StoreProductsView() {
  const { fmt, notify } = usePremium()
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [channel, setChannel] = useState<Record<string, string>>({})
  return (
    <div>
      <Head title="Store Products" sub="Everything imported from the multi-supplier feed. Assign a channel and keep pricing in sync." />
      {imported.length === 0 ? <Empty title="No store products yet" sub="Open any trending product and use Import to Store to publish it to Amazon, Shopify or eBay." /> : (
        <div className="sd-card overflow-x-auto">
          <table className="w-full min-w-[760px] text-[11px]">
            <thead><tr className="bg-slate-50 text-left text-slate-500"><th className="p-3">Product</th><th className="p-3">Supplier SKU</th><th className="p-3">Cost</th><th className="p-3">Retail</th><th className="p-3">Margin</th><th className="p-3">Channel</th><th className="p-3">Action</th></tr></thead>
            <tbody>
              {imported.map(item => (
                <tr key={item.id} className="border-t border-slate-100">
                  <td className="p-3"><div className="flex items-center gap-2"><img src={item.image} alt="" className="h-8 w-8 rounded object-cover" /><span className="font-semibold text-slate-800">{item.title}</span></div></td>
                  <td className="p-3 font-mono text-[10px] text-slate-500">{item.sku}</td>
                  <td className="p-3">{fmt(item.cost)}</td>
                  <td className="p-3 font-semibold">{fmt(item.retail)}</td>
                  <td className="p-3 text-emerald-600">{Math.round(((item.retail - item.cost) / item.retail) * 100)}%</td>
                  <td className="p-3">
                    <select value={channel[item.id] ?? 'Amazon'} onChange={event => setChannel({ ...channel, [item.id]: event.target.value })} className="rounded-md border border-slate-200 px-1.5 py-1 text-[10px]">
                      {['Amazon', 'Shopify', 'eBay'].map(option => <option key={option}>{option}</option>)}
                    </select>
                  </td>
                  <td className="p-3">
                    <button onClick={() => { setImported(current => current.filter(row => row.id !== item.id)); notify('Product removed from store') }} className="text-rose-600 hover:underline">Remove</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export function InventoryView() {
  const { notify } = usePremium()
  const [imported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [stock, setStock] = useStored<Record<string, number>>('safedropship.premium.stock', {})
  return (
    <div>
      <Head title="My Inventory" sub="Stock on hand per imported product. The zero-cancellation buffer pauses a listing when stock drops below five units." />
      {imported.length === 0 ? <Empty title="Inventory is empty" sub="Import products to start tracking stock and restock alerts." /> : (
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {imported.map(item => {
            const qty = stock[item.id] ?? 12
            return (
              <div key={item.id} className="sd-card flex items-center gap-2.5 p-3">
                <img src={item.image} alt="" className="h-11 w-11 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-semibold text-slate-800">{item.title}</div>
                  <div className={`text-[9.5px] ${qty < 5 ? 'text-amber-600' : 'text-slate-500'}`}>{qty < 5 ? 'Below buffer · paused' : 'Healthy stock'}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setStock({ ...stock, [item.id]: Math.max(0, qty - 1) })} className="h-6 w-6 rounded border border-slate-200 text-xs">−</button>
                  <span className="w-7 text-center text-[11px] font-bold">{qty}</span>
                  <button onClick={() => { setStock({ ...stock, [item.id]: qty + 1 }); notify(`${item.title} stock updated`) }} className="h-6 w-6 rounded border border-slate-200 text-xs">+</button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function PackagingView() {
  const { notify } = usePremium()
  const [settings, setSettings] = useStored<Record<string, string>>(KEYS.settings, {})
  const options = [
    { id: 'neutral', label: 'Neutral blind carton', note: 'No logo, no invoice, no promo insert — default' },
    { id: 'branded', label: 'Branded outer box', note: 'Your logo printed, supplier branding removed' },
    { id: 'eco', label: 'Recycled kraft mailer', note: 'Plastic-free mailer for soft goods' },
  ]
  const selected = settings.packaging ?? 'neutral'
  return (
    <div>
      <Head title="Packaging" sub="Packaging is applied at the prep hub before dispatch. Every option is audited against marketplace blind-shipping rules." />
      <div className="grid gap-2.5 sm:grid-cols-3">
        {options.map(option => (
          <button
            key={option.id}
            onClick={() => { setSettings({ ...settings, packaging: option.id }); notify(`${option.label} selected`) }}
            className={`sd-card p-3.5 text-left ${selected === option.id ? 'ring-2' : ''}`}
            style={selected === option.id ? { borderColor: 'var(--sd-s)' } : undefined}
          >
            <Boxes className="h-5 w-5 text-[color:var(--sd-s)]" />
            <div className="mt-2 text-[11.5px] font-bold text-slate-900">{option.label}</div>
            <div className="text-[10px] text-slate-500">{option.note}</div>
            {selected === option.id && <div className="mt-2 flex items-center gap-1 text-[9.5px] font-bold text-emerald-600"><Check className="h-3 w-3" /> Active</div>}
          </button>
        ))}
      </div>
      <div className="sd-card mt-3 p-4">
        <label className="block"><span className="sd-label">Packing slip note</span>
          <textarea
            value={settings.packingNote ?? ''}
            onChange={event => setSettings({ ...settings, packingNote: event.target.value })}
            rows={3}
            placeholder="Thank you for your order!"
            className={`${input} mt-1`}
          />
        </label>
        <button onClick={() => notify('Packaging preferences saved')} className="sd-btn sd-btn-primary mt-2 text-white" style={{ background: 'var(--sd-s)' }}>Save packaging</button>
      </div>
    </div>
  )
}

export function CustomizationView() {
  const { notify } = usePremium()
  const [profile, setProfile] = useStored<Record<string, string>>(KEYS.profile, { brand: '', tagline: '' })
  return (
    <div>
      <Head title="Customization" sub="Brand kit used across packing slips, storefronts and inserts. Supplier branding is always removed." />
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="sd-card p-4">
          <label className="block"><span className="sd-label">Brand name</span><input value={profile.brand ?? ''} onChange={event => setProfile({ ...profile, brand: event.target.value })} placeholder="Your store name" className={`${input} mt-1`} /></label>
          <label className="mt-2 block"><span className="sd-label">Tagline</span><input value={profile.tagline ?? ''} onChange={event => setProfile({ ...profile, tagline: event.target.value })} placeholder="Premium essentials, delivered" className={`${input} mt-1`} /></label>
          <button onClick={() => notify('Brand kit saved')} className="sd-btn sd-btn-primary mt-2 text-white" style={{ background: 'var(--sd-s)' }}>Save brand kit</button>
        </div>
        <div className="sd-card p-4">
          <div className="sd-label mb-2">Packing slip preview</div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-lg font-extrabold" style={{ color: 'var(--sd-p)' }}>{profile.brand || 'Your Brand'}</div>
            <div className="text-[10px] text-slate-500">{profile.tagline || 'Premium essentials, delivered'}</div>
            <div className="mt-3 h-px bg-slate-200" />
            <div className="mt-2 text-[9px] text-slate-400">Order #SD-10241 · No invoice or pricing included</div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Cart + orders                                                       */
/* ------------------------------------------------------------------ */

export function CartView() {
  const { fmt, notify, go } = usePremium()
  const [cart, setCart] = useStored<CartLine[]>(KEYS.cart, [])
  const { log } = useActivity()
  const lines = cart.map(line => ({ line, product: productById(line.id) })).filter((entry): entry is { line: CartLine; product: NonNullable<ReturnType<typeof productById>> } => Boolean(entry.product))
  const goods = lines.reduce((sum, entry) => sum + entry.product.cost * entry.line.qty, 0)
  const shipping = lines.length * 4.2
  const repack = lines.reduce((sum, entry) => sum + entry.line.qty * 0.35, 0)
  const total = goods + shipping + repack

  const setQty = (id: string, qty: number) => setCart(current => current.map(line => line.id === id ? { ...line, qty: Math.max(1, qty) } : line))

  return (
    <div>
      <Head title="Cart · Sourcing Basket" sub="Blind-safe basket with repack, compliance lock and lane pricing before you commit." />
      {lines.length === 0 ? <Empty title="Your cart is empty" sub="Add products from the trending feed, then check out with escrow protection." action={<button onClick={() => go('home')} className="sd-btn sd-btn-primary mt-1 text-white" style={{ background: 'var(--sd-s)' }}>Browse trending products</button>} /> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-2">
            {lines.map(({ line, product }) => (
              <div key={line.id} className="sd-card flex flex-wrap items-center gap-3 p-3">
                <img src={product.image} alt={product.title} className="h-12 w-12 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-bold text-slate-900">{product.title}</div>
                  <div className="text-[9.5px] text-slate-500">{product.supplier} · {product.supplierSku}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setQty(line.id, line.qty - 1)} className="h-7 w-7 rounded border border-slate-200">−</button>
                  <span className="w-8 text-center text-xs font-bold">{line.qty}</span>
                  <button onClick={() => setQty(line.id, line.qty + 1)} className="h-7 w-7 rounded border border-slate-200">+</button>
                </div>
                <div className="min-w-[70px] text-right text-[11.5px] font-bold">{fmt(product.cost * line.qty)}</div>
                <button onClick={() => setCart(current => current.filter(item => item.id !== line.id))} className="text-slate-400 hover:text-rose-600" aria-label="Remove"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
          <div className="sd-card h-fit p-4">
            <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900"><ShoppingCart className="h-4 w-4" /> Basket summary</div>
            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between"><span className="text-slate-500">Goods (factory)</span><span>{fmt(goods)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Blind repack · 3PL</span><span>{fmt(repack)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Express lanes</span><span>{fmt(shipping)}</span></div>
              <div className="mt-1 flex justify-between border-t border-slate-200 pt-1.5 text-sm font-extrabold"><span>Total</span><span>{fmt(total)}</span></div>
            </div>
            <div className="mt-2 rounded-lg bg-emerald-50 p-2 text-[9.5px] text-emerald-700">Dual-language blind lock is sent to every supplier automatically on checkout.</div>
            <button
              onClick={() => { log('Blind-safe order committed'); notify(`Order committed · ${fmt(total)} · blind lock sent in native + English`); setCart([]) }}
              className="sd-btn sd-btn-primary mt-2 w-full text-white" style={{ background: 'var(--sd-s)' }}
            >
              Place blind-safe order
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const STAGE_LABELS = ['Awaiting supplier', 'At prep warehouse', 'Dispatched · tracking verified', 'Delivered']
const SEEDED_ACTIVITY = [
  { id: 'seed-1', label: 'Account created · Safe Dropship workspace ready' },
  { id: 'seed-2', label: 'Zero Account Risk protection enabled' },
]

export function OrdersView({ scope = 'all' }: { scope?: 'all' | 'store' | 'sample' | 'wholesale' | 'inventory' | 'undelivered' }) {
  const { notify, fmt } = usePremium()
  const { orders } = useStore()
  const [query, setQuery] = useState('')
  const [stage, setStage] = useState<'all' | 0 | 1 | 2 | 3>('all')

  let scoped = orders
  if (scope === 'undelivered') scoped = orders.filter(order => order.stage < 3)
  if (scope === 'store') scoped = orders.filter(order => order.store.toLowerCase().includes('amazon') || order.store.toLowerCase().includes('shopify') || order.store.toLowerCase().includes('ebay') || order.store.toLowerCase().includes('flipkart'))
  if (scope === 'sample') scoped = orders.filter(order => order.qty <= 2)
  if (scope === 'wholesale') scoped = orders.filter(order => order.qty > 10)
  if (scope === 'inventory') scoped = orders.filter(order => order.store.toLowerCase().includes('warehouse'))

  const shown = scoped.filter(order => (stage === 'all' || order.stage === stage) && `${order.id} ${order.store} ${order.product} ${order.customer}`.toLowerCase().includes(query.toLowerCase()))

  return (
    <div>
      <Head title={scope === 'undelivered' ? 'Undelivered Orders' : scope === 'sample' ? 'Sample Orders' : scope === 'wholesale' ? 'Wholesale Orders' : scope === 'inventory' ? 'Inventory Orders' : 'Store Orders'} sub="Every order is blind-locked. Tracking can only sync to a marketplace after a live carrier scan is verified." />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 sm:w-64">
          <ClipboardList className="h-3.5 w-3.5 text-slate-400" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search order, store, customer" className="flex-1 bg-transparent text-[11px] text-slate-800 outline-none" />
        </div>
        <button onClick={() => setStage('all')} className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold ${stage === 'all' ? 'text-white' : 'border border-slate-200 text-slate-600'}`} style={stage === 'all' ? { background: 'var(--sd-s)' } : undefined}>All</button>
        {STAGE_LABELS.map((label, index) => (
          <button key={label} onClick={() => setStage(index as 0 | 1 | 2 | 3)} className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold ${stage === index ? 'text-white' : 'border border-slate-200 text-slate-600'}`} style={stage === index ? { background: 'var(--sd-s)' } : undefined}>{label}</button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty title="No orders here yet" sub={orders.length === 0 ? 'Orders sync from your connected stores. Nothing is ever auto-marked delivered without a verified carrier scan.' : 'No order matches this tab and search.'} />
      ) : (
        <div className="sd-card overflow-x-auto">
          <table className="w-full min-w-[860px] text-[11px]">
            <thead><tr className="bg-slate-50 text-left text-slate-500"><th className="p-3">Order</th><th className="p-3">Store</th><th className="p-3">Product</th><th className="p-3">Total</th><th className="p-3">Tracking</th><th className="p-3">Stage</th><th className="p-3">Action</th></tr></thead>
            <tbody>
              {shown.map(order => (
                <tr key={order.id} className="border-t border-slate-100">
                  <td className="p-3 font-semibold text-slate-800">{order.id}<div className="text-[9px] font-normal text-slate-400">{order.customer}</div></td>
                  <td className="p-3">{order.store}</td>
                  <td className="p-3 max-w-[220px]"><div className="truncate">{order.product}</div><div className="text-[9px] text-slate-400">Qty {order.qty}</div></td>
                  <td className="p-3 font-semibold">{fmt(order.total)}</td>
                  <td className="p-3">{order.verified ? <span className="flex items-center gap-1 text-emerald-600"><CheckCircle2 className="h-3 w-3" />{order.tracking}</span> : <span className="text-amber-600">Awaiting scan</span>}</td>
                  <td className="p-3">{STAGE_LABELS[order.stage]}</td>
                  <td className="p-3">
                    {order.stage < 3
                      ? <button onClick={() => { apiService.orders.advance(order.id); notify(`${order.id} advanced`) }} className="rounded-lg px-2 py-1 text-[9.5px] font-bold text-white" style={{ background: 'var(--sd-s)' }}>Advance</button>
                      : <span className="text-emerald-600">Complete</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

const VIDEOS = [
  { id: 'v1', title: 'Inbound scan & QC walkthrough', duration: '04:12', steps: ['Unload and scan supplier cartons', 'Photo evidence per SKU', 'Flag damaged units before repack'] },
  { id: 'v2', title: 'Blind repack & invoice removal', duration: '05:40', steps: ['Remove invoice, price tag and flyer', 'Poly-bag with neutral label', 'Seal with unbranded tape'] },
  { id: 'v3', title: 'Label printing & dispatch', duration: '03:28', steps: ['Generate blind label', 'Verify destination postal code', 'Handover scan to carrier'] },
  { id: 'v4', title: 'Warehouse operations tour', duration: '07:05', steps: ['Shenzhen hub floor', 'Packing stations', 'Carrier pickup lane'] },
]

export function FulfillmentView({ tab }: { tab: 'status' | 'videos' }) {
  const { notify } = usePremium()
  const { orders } = useStore()
  const [openVideo, setOpenVideo] = useState<typeof VIDEOS[number] | null>(null)
  const [watched, setWatched] = useStored<string[]>('safedropship.premium.videos', [])

  if (tab === 'videos') {
    return (
      <div>
        <Head title="Warehouse Operation Video List" sub="Short operations clips recorded at our prep hubs. Each clip maps to a step your orders pass through." />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {VIDEOS.map((video, index) => (
            <button key={video.id} onClick={() => setOpenVideo(video)} className="sd-card overflow-hidden text-left">
              <div className="relative h-28">
                <img src={products(index + 30, 1)[0].image} alt="" className="h-full w-full object-cover" />
                <span className="absolute inset-0 flex items-center justify-center bg-slate-950/35"><Play className="h-8 w-8 text-white" /></span>
                <span className="absolute bottom-1 right-1 rounded bg-slate-900/80 px-1.5 py-0.5 text-[9px] font-bold text-white">{video.duration}</span>
                {watched.includes(video.id) && <span className="absolute left-1 top-1 rounded bg-emerald-500 px-1.5 py-0.5 text-[8.5px] font-bold text-white">Watched</span>}
              </div>
              <div className="p-2.5 text-[11px] font-bold text-slate-900">{video.title}</div>
            </button>
          ))}
        </div>
        {openVideo && (
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-3" onClick={() => setOpenVideo(null)}>
            <div className="sd-card w-full max-w-lg p-4" onClick={event => event.stopPropagation()}>
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-slate-900">{openVideo.title}</div>
                <button onClick={() => setOpenVideo(null)} className="text-slate-400 hover:text-slate-700">✕</button>
              </div>
              <div className="mt-2 flex h-40 items-center justify-center rounded-xl bg-slate-900 text-white">
                <div className="text-center"><Play className="mx-auto h-7 w-7" /><div className="mt-1 text-[10px] text-white/70">Operation clip · {openVideo.duration}</div></div>
              </div>
              <ol className="mt-3 space-y-1.5 text-[11px] text-slate-600">
                {openVideo.steps.map((step, index) => <li key={step} className="flex gap-2"><span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[9px] font-bold">{index + 1}</span>{step}</li>)}
              </ol>
              <button
                onClick={() => { setWatched(current => current.includes(openVideo.id) ? current : [...current, openVideo.id]); notify('Marked as watched'); setOpenVideo(null) }}
                className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
              >
                Mark as watched
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  const columns = [
    { label: 'Awaiting supplier', value: orders.filter(order => order.stage === 0).length, tone: '#D97706' },
    { label: 'At prep warehouse', value: orders.filter(order => order.stage === 1).length, tone: '#2563EB' },
    { label: 'Dispatched', value: orders.filter(order => order.stage === 2).length, tone: '#7C3AED' },
    { label: 'Delivered', value: orders.filter(order => order.stage === 3).length, tone: '#059669' },
  ]
  return (
    <div>
      <Head title="Fulfillment Status" sub="Live state of every parcel at the prep hub. Nothing advances without a verified carrier checkpoint." />
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {columns.map(column => (
          <div key={column.label} className="sd-card p-3.5">
            <div className="h-1 w-8 rounded-full" style={{ background: column.tone }} />
            <div className="mt-2 text-2xl font-extrabold text-slate-900">{column.value}</div>
            <div className="text-[10.5px] font-semibold text-slate-500">{column.label}</div>
          </div>
        ))}
      </div>
      <div className="sd-card mt-3 p-4">
        <div className="text-sm font-bold text-slate-900">Warehouse checklist</div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {['Inbound scanned', 'Blind repacked', 'FNSKU labelled', 'Dispatched', 'Tracking verified', 'Carrier picked up'].map((step, index) => (
            <div key={step} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-[10.5px]">
              <span className={`flex h-4 w-4 items-center justify-center rounded-full text-white ${index < 4 ? 'bg-emerald-500' : 'bg-slate-300'}`}><Check className="h-2.5 w-2.5" /></span>{step}
            </div>
          ))}
        </div>
        <button onClick={() => notify('Fulfillment report downloaded')} className="sd-btn sd-btn-ghost mt-3 !py-1.5 !text-[10.5px]">Download fulfilment report</button>
      </div>
    </div>
  )
}

export function DisputesView() {
  const { notify, fmt } = usePremium()
  const [disputes, setDisputes] = useStored<{ id: string; orderId: string; issue: string; amount: string; status: string; at: string }[]>('safedropship.premium.disputes', [])
  const [orderId, setOrderId] = useState('')
  const [issue, setIssue] = useState('Damaged item')
  const [amount, setAmount] = useState('')

  const submit = () => {
    if (!orderId.trim()) { notify('Enter the order ID for the dispute'); return }
    setDisputes(current => [{ id: `DP-${Date.now().toString(36).toUpperCase()}`, orderId: orderId.trim(), issue, amount: amount || '0.00', status: 'Under review', at: new Date().toISOString() }, ...current])
    setOrderId(''); setAmount('')
    notify('Dispute opened · refund decision within 48h')
  }

  return (
    <div>
      <Head title="Disputes & Refund Claims" sub="Open a claim on any order. Escrow protects the refund until evidence is reviewed." />
      <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <div className="sd-card p-4">
          <div className="mb-2 text-sm font-bold text-slate-900">Open a dispute</div>
          <label className="block"><span className="sd-label">Order ID</span><input value={orderId} onChange={event => setOrderId(event.target.value)} placeholder="SD-10241" className={`${input} mt-1`} /></label>
          <label className="mt-2 block"><span className="sd-label">Issue</span>
            <select value={issue} onChange={event => setIssue(event.target.value)} className={`${input} mt-1`}>
              {['Damaged item', 'Not delivered', 'Wrong item', 'Quality issue', 'Customs fee'].map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="mt-2 block"><span className="sd-label">Claim amount ($)</span><input value={amount} onChange={event => setAmount(event.target.value)} placeholder="24.99" className={`${input} mt-1`} /></label>
          <button onClick={submit} className="sd-btn sd-btn-primary mt-2 w-full text-white" style={{ background: 'var(--sd-s)' }}><Scale className="h-3.5 w-3.5" /> Submit dispute</button>
        </div>
        <div className="space-y-2">
          {disputes.length === 0 && <Empty title="No open disputes" sub="Claims you open will be tracked here with status and refund amount." />}
          {disputes.map(dispute => (
            <div key={dispute.id} className="sd-card flex items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-bold text-slate-900">{dispute.id} · Order {dispute.orderId}</div>
                <div className="text-[10px] text-slate-500">{dispute.issue} · claim {fmt(Number(dispute.amount) || 0)}</div>
              </div>
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-700">{dispute.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Services / wallet / tickets / prime / calculator                    */
/* ------------------------------------------------------------------ */

const PLANS = [
  { id: 'free', name: 'Free', price: '$0', note: '1 store · 50 imports', perks: ['Blind-shipping lock', 'Supplier search', 'Community access'] },
  { id: 'prime', name: 'Prime', price: '$49/mo', note: '3 stores · 2,000 imports', perks: ['Priority sourcing agents', 'Lower 3PL rates', 'AI product finder'] },
  { id: 'elite', name: 'Elite', price: '$199/mo', note: 'Unlimited stores', perks: ['Dedicated agent', 'Group buying power', 'Private deal flow'] },
]

export function SubscribeServiceView() {
  const { notify } = usePremium()
  const [plan, setPlan] = useStored<string>(KEYS.settings + '.plan', 'free')
  return (
    <div>
      <Head title="Subscribe Service" sub="Sourcing, fulfilment and agent capacity in one subscription. Cancel any time." />
      <div className="grid gap-3 sm:grid-cols-3">
        {PLANS.map(item => (
          <div key={item.id} className={`sd-card flex flex-col p-4 ${plan === item.id ? 'ring-2' : ''}`} style={plan === item.id ? { borderColor: 'var(--sd-s)' } : undefined}>
            <div className="flex items-center justify-between"><div className="text-sm font-extrabold text-slate-900">{item.name}</div>{item.id === 'prime' && <Crown className="h-4 w-4 text-amber-500" />}</div>
            <div className="mt-1 text-2xl font-extrabold" style={{ color: 'var(--sd-p)' }}>{item.price}</div>
            <div className="text-[10px] text-slate-500">{item.note}</div>
            <ul className="mt-2 flex-1 space-y-1 text-[10.5px] text-slate-600">{item.perks.map(perk => <li key={perk} className="flex items-center gap-1"><Check className="h-3 w-3 text-emerald-500" />{perk}</li>)}</ul>
            <button onClick={() => { setPlan(item.id); notify(`${item.name} plan activated`) }} className={`sd-btn mt-3 w-full ${plan === item.id ? 'sd-btn-accent' : 'sd-btn-primary text-white'}`} style={plan === item.id ? undefined : { background: 'var(--sd-s)' }}>
              {plan === item.id ? 'Current plan' : `Choose ${item.name}`}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

export function ThreePLView() {
  const { notify } = usePremium()
  const [bookings, setBookings] = useStored<{ id: string; service: string; units: string; at: string }[]>('safedropship.premium.bookings', [])
  const services = [
    { name: 'Prep Warehouse', price: '$0.35 / unit', sla: 'Same-day inbound scan' },
    { name: 'Blind Packaging', price: '$0.28 / unit', sla: '24h dispatch' },
    { name: 'FBA Prep', price: '$0.55 / unit', sla: '48h to FBA dock' },
  ]
  return (
    <div>
      <Head title="3PL Fulfillment" sub="Our prep hubs in Shenzhen, Yiwu and Tiruppur receive, inspect, repack and dispatch under your brand." />
      <div className="grid gap-3 sm:grid-cols-3">
        {services.map(service => (
          <div key={service.name} className="sd-card flex flex-col p-3.5">
            <Truck className="h-5 w-5 text-[color:var(--sd-s)]" />
            <div className="mt-2 text-[12.5px] font-bold text-slate-900">{service.name}</div>
            <div className="text-[10px] text-slate-500">{service.price} · {service.sla}</div>
            <button
              onClick={() => { setBookings(current => [{ id: `BK-${Date.now().toString(36).toUpperCase()}`, service: service.name, units: '500', at: new Date().toISOString() }, ...current]); notify(`${service.name} booked · first slot tomorrow 08:00`) }}
              className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
            >
              Book capacity
            </button>
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {bookings.map(booking => (
          <div key={booking.id} className="sd-card flex items-center gap-2 p-3 text-[11px]">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span className="font-semibold text-slate-800">{booking.service}</span>
            <span className="text-slate-500">· {booking.units} units · {booking.id}</span>
            <span className="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">Confirmed</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function WalletView() {
  const { notify } = usePremium()
  const [transactions] = useStored<{ id: string; label: string; at: string }[]>(KEYS.activity, [])
  return (
    <div>
      <Head title="Wallet" sub="Sourcing balance, payouts and Safe Dropship credits. Escrow keeps buyer funds protected until delivery." />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sd-hero rounded-2xl p-4 text-white">
          <div className="text-[10px] uppercase tracking-[0.18em] text-white/70">Available balance</div>
          <div className="mt-1 text-3xl font-extrabold">$0.00</div>
          <div className="mt-0.5 text-[10px] text-white/60">Escrow held: $0.00</div>
          <div className="mt-3 flex gap-1.5">
            <button onClick={() => notify('Add funds requires a bound card — open Settings → Auto-payment Management')} className="rounded-lg bg-white/15 px-2.5 py-1.5 text-[10px] font-bold">Add funds</button>
            <button onClick={() => notify('Withdrawal requests unlock after your first sale')} className="rounded-lg bg-white/15 px-2.5 py-1.5 text-[10px] font-bold">Withdraw</button>
          </div>
        </div>
        <div className="sd-card p-4"><div className="text-[10px] uppercase text-slate-400">Points</div><div className="text-2xl font-extrabold text-slate-900">0</div><div className="text-[10px] text-slate-500">Earn 1 point per $1 sourced.</div></div>
        <div className="sd-card p-4"><div className="text-[10px] uppercase text-slate-400">Coupons</div><div className="text-2xl font-extrabold text-slate-900">1</div><div className="text-[10px] text-slate-500">Welcome coupon applied at checkout.</div></div>
      </div>
      <div className="sd-card mt-3 p-4">
        <div className="text-sm font-bold text-slate-900">Recent wallet activity</div>
        <div className="mt-2 space-y-1.5">
          {transactions.length === 0 && <div className="text-[11px] text-slate-500">No wallet activity yet. Committed orders and refunds appear here.</div>}
          {transactions.slice(0, 8).map(item => (
            <div key={item.id} className="flex items-center gap-2 border-b border-slate-100 py-1.5 text-[10.5px] last:border-0">
              <Wallet className="h-3.5 w-3.5 text-slate-400" /><span className="text-slate-700">{item.label}</span><span className="ml-auto text-slate-400">{new Date(item.at).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function TicketView() {
  const { notify } = usePremium()
  const [tickets, setTickets] = useStored<{ id: string; subject: string; category: string; message: string; status: string; at: string }[]>(KEYS.tickets, [])
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('Order issue')
  const [message, setMessage] = useState('')

  const submit = () => {
    if (!subject.trim() || !message.trim()) { notify('Add a subject and message first'); return }
    setTickets(current => [{ id: `TK-${Date.now().toString(36).toUpperCase()}`, subject: subject.trim(), category, message: message.trim(), status: 'Open', at: new Date().toISOString() }, ...current])
    setSubject(''); setMessage('')
    notify('Ticket created · median reply 11 minutes')
  }

  return (
    <div>
      <Head title="Support Tickets" sub="24/7 sourcing, order and payout support. Median first reply is 11 minutes." />
      <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <div className="sd-card p-4">
          <div className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-900"><TicketIcon className="h-4 w-4" /> New ticket</div>
          <label className="block"><span className="sd-label">Subject</span><input value={subject} onChange={event => setSubject(event.target.value)} placeholder="Order SD-10241 has not shipped" className={`${input} mt-1`} /></label>
          <label className="mt-2 block"><span className="sd-label">Category</span>
            <select value={category} onChange={event => setCategory(event.target.value)} className={`${input} mt-1`}>
              {['Order issue', 'Sourcing', 'Shipping', 'Payout', 'Account'].map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="mt-2 block"><span className="sd-label">Message</span><textarea value={message} onChange={event => setMessage(event.target.value)} rows={4} className={`${input} mt-1`} placeholder="Describe the issue and include the order ID." /></label>
          <button onClick={submit} className="sd-btn sd-btn-primary mt-2 w-full text-white" style={{ background: 'var(--sd-s)' }}>Submit ticket</button>
        </div>
        <div className="space-y-2">
          {tickets.length === 0 && <Empty title="No tickets yet" sub="Questions about sourcing, shipping or payouts? Open a ticket and the team replies 24/7." />}
          {tickets.map(ticket => (
            <div key={ticket.id} className="sd-card p-3">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11.5px] font-bold text-slate-900">{ticket.subject}</div>
                  <div className="text-[9.5px] text-slate-500">{ticket.id} · {ticket.category}</div>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${ticket.status === 'Open' ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>{ticket.status}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-[10px] text-slate-500">{ticket.message}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function PrimeView() {
  const { notify } = usePremium()
  const [prime, setPrime] = useStored<boolean>('safedropship.premium.prime', false)
  return (
    <div>
      <Head title="Safe Dropship Prime" sub="Priority sourcing, lower fulfilment rates and dedicated agent capacity for scaling sellers." />
      <div className="sd-hero rounded-2xl p-5 text-white">
        <div className="flex flex-wrap items-center gap-3">
          <Crown className="h-8 w-8 text-amber-300" />
          <div className="min-w-0 flex-1">
            <div className="text-xl font-extrabold">Prime membership</div>
            <div className="text-[11px] text-white/70">$49/month · cancel any time · 14-day money-back guarantee</div>
          </div>
          <button onClick={() => { setPrime(!prime); notify(prime ? 'Prime membership cancelled' : 'Prime activated · benefits live now') }} className="sd-btn sd-btn-accent">
            {prime ? 'Cancel Prime' : 'Activate Prime'}
          </button>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { title: 'Priority agents', note: 'Dedicated senior agent with 2-hour replies.' },
          { title: 'Lower 3PL rates', note: 'Up to 22% off prep and blind packaging.' },
          { title: 'Group buying', note: 'Pool orders with other sellers for factory tier pricing.' },
          { title: 'AI product finder', note: 'Unlimited AI credits for niche and product research.' },
        ].map(item => (
          <div key={item.title} className="sd-card p-3.5">
            <ShieldCheck className="h-5 w-5 text-[color:var(--sd-s)]" />
            <div className="mt-2 text-[11.5px] font-bold text-slate-900">{item.title}</div>
            <div className="text-[10px] text-slate-500">{item.note}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

const COURIERS = [
  { name: 'Safe Dropship Express (blind-safe)', base: 9.9, perKg: 3.4, min: 4, max: 7 },
  { name: 'DHL Express', base: 18.4, perKg: 5.6, min: 3, max: 5 },
  { name: 'FedEx Priority', base: 16.9, perKg: 5.1, min: 3, max: 6 },
  { name: 'YunExpress / 4PX', base: 7.4, perKg: 2.9, min: 5, max: 8 },
]

const SHIP_COUNTRIES = [
  { id: 'US', label: 'United States', factor: 1 },
  { id: 'GB', label: 'United Kingdom', factor: 1.06 },
  { id: 'CA', label: 'Canada', factor: 1.09 },
  { id: 'AU', label: 'Australia', factor: 1.14 },
  { id: 'DE', label: 'Germany / EU', factor: 1.05 },
  { id: 'IN', label: 'India', factor: 1.02 },
]

export function ShippingCalculatorView() {
  const [country, setCountry] = useState('US')
  const [weight, setWeight] = useState('450')
  const [length, setLength] = useState('22')
  const [width, setWidth] = useState('16')
  const [height, setHeight] = useState('8')
  const [qty, setQty] = useState('1')

  const factor = SHIP_COUNTRIES.find(item => item.id === country)?.factor ?? 1
  const volumetric = (Number(length) * Number(width) * Number(height)) / 5000
  const chargeable = Math.max(0.1, Math.max(Number(weight) / 1000, volumetric)) * Math.max(1, Number(qty) || 1)

  return (
    <div>
      <Head title="Shipping Calculation" sub="Estimate blind-safe carrier cost and delivery time by destination, weight and carton size." />
      <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr]">
        <div className="sd-card p-4">
          <div className="grid grid-cols-2 gap-2">
            <label className="block col-span-2"><span className="sd-label">Destination country</span>
              <select value={country} onChange={event => setCountry(event.target.value)} className={`${input} mt-1`}>
                {SHIP_COUNTRIES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label className="block"><span className="sd-label">Weight (g)</span><input value={weight} onChange={event => setWeight(event.target.value)} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Quantity</span><input value={qty} onChange={event => setQty(event.target.value)} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Length (cm)</span><input value={length} onChange={event => setLength(event.target.value)} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Width (cm)</span><input value={width} onChange={event => setWidth(event.target.value)} className={`${input} mt-1`} /></label>
            <label className="block col-span-2"><span className="sd-label">Height (cm)</span><input value={height} onChange={event => setHeight(event.target.value)} className={`${input} mt-1`} /></label>
          </div>
          <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] text-slate-600">
            Chargeable weight <span className="font-bold">{chargeable.toFixed(2)} kg</span> (volumetric {volumetric.toFixed(2)} kg)
          </div>
        </div>
        <div className="space-y-2">
          {COURIERS.map(courier => {
            const cost = (courier.base + courier.perKg * chargeable) * factor
            return (
              <div key={courier.name} className="sd-card flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-bold text-slate-900">{courier.name}</div>
                  <div className="text-[10px] text-slate-500">{courier.min + (factor > 1.1 ? 1 : 0)}–{courier.max + (factor > 1.1 ? 1 : 0)} days · tracking included</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-extrabold text-slate-900">${cost.toFixed(2)}</div>
                  <div className="text-[9px] text-slate-500">${(cost / Math.max(1, Number(qty) || 1)).toFixed(2)} / unit</div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function ActivityView() {
  const { activity } = useActivity()
  const { go } = usePremium()
  const seeded = SEEDED_ACTIVITY.map(item => ({ ...item, at: '' }))
  const list = activity.length > 0 ? activity : seeded
  return (
    <div>
      <Head title="Recent Activity" sub="Everything that happened on your account, newest first." right={<button onClick={() => go('home')} className="sd-btn sd-btn-ghost">Back to dashboard</button>} />
      <div className="sd-card divide-y divide-slate-100">
        {list.map(item => (
          <div key={item.id} className="flex items-center gap-2.5 p-3 text-[11px]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100"><History className="h-3 w-3 text-slate-500" /></span>
            <span className="flex-1 text-slate-700">{item.label}</span>
            <span className="text-[9.5px] text-slate-400">{item.at ? new Date(item.at).toLocaleString() : 'Just now'}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

