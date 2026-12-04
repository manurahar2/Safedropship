import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BadgeCheck, Boxes, ChevronRight, Clock, GraduationCap, Lock, MessageSquare,
  Package, Plug, ShieldCheck, ShoppingCart, Star, Store, Truck, Warehouse, Zap,
} from 'lucide-react'
import { apiService } from '../data/apiService'
import { useStore } from '../data/useStore'
import { safetyMeta } from '../data/products'
import { showcaseProducts, usd, type ShowcaseProduct } from '../data/marketplace'
import { useShipping } from '../components/shippingContext'
import BlindRepackToggle from '../components/BlindRepackToggle'
import AppConnectionModal from '../components/AppConnectionModal'
import { APP_DEFINITIONS, appDefinition, disconnectApp, getConnectedApps, type AppConnection, type AppDefinition, type AppId } from '../data/appsService'
import { usePlan } from '../data/planContext'
import { catalog } from '../data/products'

const head = (title: string, sub: string, right?: React.ReactNode) => (
  <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
    <div>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-sm text-slate-400 mt-1">{sub}</p>
    </div>
    {right}
  </div>
)

/* ------------------------------------------------------------------ */
/* Sourcing group                                                      */
/* ------------------------------------------------------------------ */

const factories = [
  { name: 'Shenzhen VoltTech Electronics', country: 'China · 1688', category: 'Consumer Electronics', moq: 20, lead: '2–4 days', rating: 4.9, orders: '38,400', years: 9, blind: true },
  { name: 'Yiwu HomeEase Manufacturing', country: 'China · CJ Hub', category: 'Home & Garden', moq: 30, lead: '3–5 days', rating: 4.7, orders: '21,900', years: 6, blind: true },
  { name: 'Guangzhou FitLine Wearables', country: 'China · Taobao', category: 'Wearables', moq: 50, lead: '4–6 days', rating: 4.2, orders: '12,600', years: 4, blind: false },
  { name: 'Tiruppur Knit Cluster', country: 'India · IndiaMART', category: "Men's Clothing", moq: 100, lead: '5–7 days', rating: 4.6, orders: '9,300', years: 5, blind: true },
  { name: 'Seoul K-Beauty Labs', country: 'South Korea · Gmarket', category: 'Health & Beauty', moq: 40, lead: '4–6 days', rating: 4.8, orders: '15,100', years: 7, blind: true },
  { name: 'Osaka Precision Works', country: 'Japan · Rakuten', category: 'Computer & Office', moq: 10, lead: '3–5 days', rating: 4.9, orders: '7,800', years: 11, blind: true },
  { name: 'Pune Auto Components', country: 'India · Direct', category: 'Automobiles', moq: 60, lead: '6–9 days', rating: 4.4, orders: '6,200', years: 8, blind: false },
  { name: 'Ningbo Bag & Shoe Works', country: 'China · Alibaba', category: 'Bags & Shoes', moq: 25, lead: '3–6 days', rating: 4.5, orders: '18,700', years: 10, blind: true },
  { name: 'Istanbul Textile House', country: 'Turkey · Direct', category: "Women's Clothing", moq: 80, lead: '4–7 days', rating: 4.3, orders: '5,400', years: 6, blind: true },
]

export function FactoriesView({ notify }: { notify: (m: string) => void }) {
  return (
    <div>
      {head('Factories & Verified Suppliers', '12,000+ audited factories across China, India, Korea, Japan and Turkey — 5-point blind-packaging verification on every one.')}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {factories.map(factory => (
          <div key={factory.name} className="glass-card rounded-xl p-4 flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold leading-snug">{factory.name}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{factory.country} · {factory.category}</div>
              </div>
              {factory.blind
                ? <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[9.5px] font-bold text-emerald-400"><ShieldCheck className="w-3 h-3" /> BLIND-SAFE</span>
                : <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[9.5px] font-bold text-amber-400">REPACK</span>}
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3 text-[11px]">
              <div><div className="text-slate-500 text-[10px]">Rating</div><div className="font-bold flex items-center gap-1"><Star className="w-3 h-3 text-amber-400" />{factory.rating}</div></div>
              <div><div className="text-slate-500 text-[10px]">Orders</div><div className="font-bold">{factory.orders}</div></div>
              <div><div className="text-slate-500 text-[10px]">MOQ</div><div className="font-bold">{factory.moq} pcs</div></div>
            </div>
            <div className="mt-3 text-[11px] text-slate-400 flex items-center gap-3">
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{factory.lead}</span>
              <span className="flex items-center gap-1"><BadgeCheck className="w-3 h-3 text-emerald-400" />{factory.years} yrs verified</span>
            </div>
            <button onClick={() => notify(`RFQ sent to ${factory.name} · response under 4h`)} className="mt-3 w-full py-2 rounded-lg maroon-btn text-white text-xs font-semibold flex items-center justify-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" /> Request quote · MOQ {factory.moq}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

const brands = [
  { name: 'VoltTech', niche: 'Charging & power', region: 'China · global', skus: 214, royalty: '6%', moq: 50 },
  { name: 'HomeEase', niche: 'Kitchen & storage', region: 'China · EU', skus: 388, royalty: '5%', moq: 30 },
  { name: 'K-Beauty Lab', niche: 'Skincare', region: 'South Korea', skus: 96, royalty: '8%', moq: 40 },
  { name: 'Nordic Nest', niche: 'Home decor', region: 'Germany', skus: 142, royalty: '7%', moq: 25 },
  { name: 'TrailForge', niche: 'Outdoor gear', region: 'USA', skus: 178, royalty: '6%', moq: 60 },
  { name: 'Tiruppur Threads', niche: 'Knitwear', region: 'India', skus: 260, royalty: '4%', moq: 100 },
  { name: 'Sakura Home', niche: 'Small appliances', region: 'Japan', skus: 84, royalty: '9%', moq: 20 },
  { name: 'Atlas Auto', niche: 'Car care', region: 'Turkey', skus: 132, royalty: '5%', moq: 80 },
]

export function BrandsView({ notify }: { notify: (m: string) => void }) {
  return (
    <div>
      {head('Brands & Private Label', 'License a ready brand or launch your own with ODM tooling, packaging design and blind-labelled cartons.',
        <button onClick={() => notify('Private label brief started · design team notified')} className="px-4 py-2 rounded-lg maroon-btn text-white text-xs font-semibold">Start private label brief</button>)}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {brands.map(brand => (
          <div key={brand.name} className="glass-card rounded-xl p-4 flex flex-col">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-maroon-600 to-slateblue-600 flex items-center justify-center text-xs font-bold mb-2.5">{brand.name.slice(0, 2).toUpperCase()}</div>
            <div className="text-sm font-bold">{brand.name}</div>
            <div className="text-[11px] text-slate-400">{brand.niche}</div>
            <div className="mt-2 space-y-1 text-[11px] text-slate-300">
              <div className="flex justify-between"><span className="text-slate-500">Region</span><span>{brand.region}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">SKUs</span><span>{brand.skus}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Royalty</span><span>{brand.royalty}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">MOQ</span><span>{brand.moq} pcs</span></div>
            </div>
            <button onClick={() => notify(`${brand.name} licence request sent`)} className="mt-3 w-full py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5">Request licence</button>
          </div>
        ))}
      </div>
    </div>
  )
}

export function StoresView({ notify }: { notify: (m: string) => void }) {
  const { stores, orders } = useStore()
  const [since] = useState(() => Date.now() - 30 * 86_400_000)
  const ordersFor = (name: string) =>
    orders.filter(order => order.store === name && (!order.createdAt || new Date(order.createdAt).getTime() >= since)).length
  return (
    <div>
      {head('Stores & Channels', 'Connected marketplaces sync stock, price and tracking every 15 minutes through the SafeDropship cloud.')}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {stores.map(store => (
          <div key={store.id} className="glass-card rounded-xl p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-semibold flex items-center gap-2"><Store className="w-4 h-4 text-maroon-500" /> {store.name}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{store.region}</div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border ${store.connected ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-slate-500/10 border-slate-500/30 text-slate-400'}`}>
                {store.connected ? 'CONNECTED' : 'OFFLINE'}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
              <div><div className="text-slate-500 text-[10px]">Orders · 30d</div><div className="font-bold">{ordersFor(store.name).toLocaleString()}</div></div>
              <div><div className="text-slate-500 text-[10px]">Policy shield</div><div className="font-bold text-emerald-400">Active</div></div>
            </div>
            <button
              onClick={() => { apiService.stores.toggle(store.id); notify(`${store.name} ${store.connected ? 'disconnected' : 'connected'}`) }}
              className={`mt-3 w-full py-2 rounded-lg text-xs font-semibold ${store.connected ? 'border border-glassborder hover:bg-white/5' : 'maroon-btn text-white'}`}
            >
              {store.connected ? 'Disconnect' : 'Connect store'}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Community group                                                     */
/* ------------------------------------------------------------------ */

const agents = [
  { name: 'Mei Lin', role: 'China sourcing agent · Yiwu', rating: 4.9, deals: 812, langs: 'EN / 中文' },
  { name: 'Arjun Rao', role: 'India B2B agent · Tiruppur', rating: 4.7, deals: 544, langs: 'EN / हिन्दी' },
  { name: 'Ji-woo Park', role: 'Korea beauty agent · Seoul', rating: 4.8, deals: 391, langs: 'EN / 한국어' },
  { name: 'Haruto Sato', role: 'Japan electronics agent · Osaka', rating: 4.9, deals: 276, langs: 'EN / 日本語' },
  { name: 'Selim Kaya', role: 'Turkey textile agent · Istanbul', rating: 4.5, deals: 188, langs: 'EN / Türkçe' },
  { name: 'Lucas Almeida', role: 'Brazil import agent · São Paulo', rating: 4.4, deals: 121, langs: 'EN / PT' },
]

const mentors = [
  { name: 'Amazon US Scaling', host: 'Dana Whitfield · $2.4M/yr', seats: 12, price: 'Free for Pro', tag: 'Live weekly' },
  { name: 'Flipkart & Amazon IN', host: 'Rahul Menon · 9,800 orders/mo', seats: 20, price: '$0', tag: 'Starts Monday' },
  { name: 'Blind Packaging Clinic', host: 'SafeDropship 3PL team', seats: 8, price: 'Included', tag: 'Hands-on' },
  { name: 'EU VAT & IOSS Lab', host: 'Anouk de Vries · CPA', seats: 15, price: '$49', tag: 'Compliance' },
]

const elites = [
  { name: 'NovaCommerce', region: '🇺🇸 USA', revenue: '$412,880', margin: '34.8%', stores: 6 },
  { name: 'Maroon Retail Co.', region: '🇬🇧 UK', revenue: '$286,140', margin: '31.2%', stores: 4 },
  { name: 'BlueLane Fulfilment', region: '🇮🇳 India', revenue: '$198,420', margin: '29.6%', stores: 5 },
  { name: 'Seoul Skin Studio', region: '🇰🇷 Korea', revenue: '$164,700', margin: '36.1%', stores: 3 },
]

const posts = [
  { who: 'Dana W.', role: 'Amazon US · 6 stores', text: 'Cloned the charging-stand winner to Shopify and Amazon UK — 42 units in the first 36 hours with the blind lock confirmed.', likes: 84 },
  { who: 'Rahul M.', role: 'Flipkart · India', text: 'The 3PL repack removed the supplier logo from the blender and my dispute rate dropped from 2.1% to 0.4%.', likes: 61 },
  { who: 'Ji-woo P.', role: 'Coupang · Korea', text: 'English Lock caught a Korean title with a restricted claim before publish. That alone saved the listing.', likes: 47 },
]

export function CommunityView({ kind, notify }: { kind: 'community' | 'agents' | 'mentors' | 'elites'; notify: (m: string) => void }) {
  if (kind === 'agents') {
    return (
      <div>
        {head('Sourcing Agents', 'Local agents negotiate, inspect and consolidate — paid only from escrow on verified delivery.')}
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {agents.map(agent => (
            <div key={agent.name} className="glass-card rounded-xl p-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-slateblue-600 to-maroon-600 flex items-center justify-center text-xs font-bold">{agent.name.slice(0, 1)}</div>
                <div>
                  <div className="text-sm font-semibold">{agent.name}</div>
                  <div className="text-[11px] text-slate-400">{agent.role}</div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-300">
                <span className="flex items-center gap-1"><Star className="w-3 h-3 text-amber-400" />{agent.rating}</span>
                <span>{agent.deals} deals</span>
                <span className="text-slate-400">{agent.langs}</span>
              </div>
              <button onClick={() => notify(`Agent ${agent.name} briefed · response under 2h`)} className="mt-3 w-full py-2 rounded-lg maroon-btn text-white text-xs font-semibold">Brief this agent</button>
            </div>
          ))}
        </div>
      </div>
    )
  }
  if (kind === 'mentors') {
    return (
      <div>
        {head('Mentors', 'Live coaching from operators running the exact channels you sell on.')}
        <div className="grid md:grid-cols-2 gap-4">
          {mentors.map(mentor => (
            <div key={mentor.name} className="glass-card rounded-xl p-4 flex items-start gap-3">
              <GraduationCap className="w-5 h-5 text-maroon-500 mt-0.5" />
              <div className="flex-1">
                <div className="text-sm font-semibold">{mentor.name}</div>
                <div className="text-[11px] text-slate-400">{mentor.host}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px] text-slate-300">
                  <span className="px-2 py-0.5 rounded-full bg-slateblue-600/20 border border-slateblue-500/30">{mentor.tag}</span>
                  <span>{mentor.seats} seats</span>
                  <span className="text-emerald-400">{mentor.price}</span>
                </div>
              </div>
              <button onClick={() => notify(`Seat requested · ${mentor.name}`)} className="px-3 py-1.5 rounded-lg border border-glassborder text-[11px] font-semibold hover:bg-white/5">Join</button>
            </div>
          ))}
        </div>
      </div>
    )
  }
  if (kind === 'elites') {
    return (
      <div>
        {head('Elites', 'Top SafeDropship operators this quarter, ranked by verified net profit.')}
        <div className="glass-card rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-navy-950/60 text-[10px] uppercase tracking-wider text-slate-400">
              <tr><th className="text-left p-3">#</th><th className="text-left p-3">Seller</th><th className="p-3">Region</th><th className="p-3">Net revenue</th><th className="p-3">Margin</th><th className="p-3">Stores</th></tr>
            </thead>
            <tbody>
              {elites.map((elite, index) => (
                <tr key={elite.name} className="border-t border-glassborder">
                  <td className="p-3 font-bold text-maroon-500">{index + 1}</td>
                  <td className="p-3 font-semibold">{elite.name}</td>
                  <td className="p-3 text-center text-slate-300">{elite.region}</td>
                  <td className="p-3 text-center">{elite.revenue}</td>
                  <td className="p-3 text-center text-emerald-400">{elite.margin}</td>
                  <td className="p-3 text-center">{elite.stores}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }
  return (
    <div>
      {head('Community', 'Operators sharing what actually ships — compliance wins, lane data and margin experiments.')}
      <div className="space-y-3 max-w-3xl">
        {posts.map(post => (
          <div key={post.who} className="glass-card rounded-xl p-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-maroon-600 to-slateblue-600 flex items-center justify-center text-[11px] font-bold">{post.who.slice(0, 1)}</div>
              <div>
                <div className="text-sm font-semibold">{post.who}</div>
                <div className="text-[10.5px] text-slate-400">{post.role}</div>
              </div>
              <span className="ml-auto text-[10px] text-slate-500">{post.likes} upvotes</span>
            </div>
            <p className="text-sm text-slate-300 mt-2.5 leading-relaxed">{post.text}</p>
            <button onClick={() => notify('Reply posted to the community thread')} className="mt-2.5 text-[11px] font-semibold text-maroon-500 hover:text-white flex items-center gap-1">
              Reply <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Workspace group                                                     */
/* ------------------------------------------------------------------ */

export function MyProductsView({ notify }: { notify: (m: string) => void }) {
  const navigate = useNavigate()
  const { products } = useStore()
  return (
    <div>
      {head('My Products', 'Everything you have sourced or imported, with live origin, listing date and active/paused control.')}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {products.map(product => {
          const meta = safetyMeta[product.badge]
          return (
            <div key={product.id} className="glass-card rounded-xl p-4 flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{product.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{product.origin.hub} · {product.origin.country} · listed {product.listedAt}</div>
                </div>
                <span className={`px-2 py-0.5 rounded border text-[9.5px] font-bold shrink-0 ${meta.cls}`}>{product.active ? 'Active' : 'Paused'}</span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                <div><div className="text-slate-500 text-[10px]">Price</div><div className="font-bold">${product.price.toFixed(2)}</div></div>
                <div><div className="text-slate-500 text-[10px]">Cost</div><div className="font-bold">${product.cost.toFixed(2)}</div></div>
                <div><div className="text-slate-500 text-[10px]">Channels</div><div className="font-bold">{product.channels.length}</div></div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={() => { apiService.products.update(product.id, { active: !product.active }); notify(`${product.name} ${product.active ? 'paused' : 'activated'}`) }}
                  className={`flex-1 py-2 rounded-lg text-[11px] font-semibold border ${product.active ? 'border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10' : 'border-glassborder text-slate-300 hover:bg-white/5'}`}
                >
                  {product.active ? 'Active · pause' : 'Paused · activate'}
                </button>
                <button onClick={() => navigate(`/dashboard/product/${product.id}`)} className="flex-1 py-2 rounded-lg maroon-btn text-white text-[11px] font-semibold">Open</button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const cartSeed = ['sc-7', 'sc-58', 'sc-121']

export function CartView({ notify }: { notify: (m: string) => void }) {
  const { from, to, openCalculator } = useShipping()
  const picks = cartSeed
    .map(id => showcaseProducts.find(product => product.id === id))
    .filter((item): item is ShowcaseProduct => Boolean(item))
  const [qty, setQty] = useState<Record<string, number>>({ [picks[0].id]: 20, [picks[1].id]: 10, [picks[2].id]: 15 })
  const [blindRepack, setBlindRepack] = useState<boolean>(() => {
    try { const v = window.localStorage.getItem('safedropship.blindRepack.cart'); if (v !== null) return v === 'true' } catch { /* ignore */ }
    return true
  })
  useEffect(() => { try { window.localStorage.setItem('safedropship.blindRepack.cart', String(blindRepack)) } catch { /* ignore */ } }, [blindRepack])

  const lines = picks.map(pick => {
    const quantity = qty[pick.id] ?? 1
    const goods = pick.cost * quantity
    const repack = 0.35 * quantity
    const lane = 4.2 + (pick.grams / 1000) * 3.4
    return { pick, quantity, goods, repack, lane, total: goods + repack + lane }
  })
      const goods = lines.reduce((sum, line) => sum + line.goods, 0)
    const repack = lines.reduce((sum, line) => sum + line.repack, 0)
    const lanes = lines.reduce((sum, line) => sum + line.lane, 0)
    const blindFee = blindRepack ? lines.reduce((sum, line) => sum + (line.quantity > 50 ? 1.0 : 0.5) * Math.ceil(line.quantity / 10), 0) : 0
    const total = goods + repack + lanes + blindFee

  return (
    <div>
      {head('Cart · Sourcing Basket', `Blind-safe basket for ${from} → ${to}. Repack, compliance lock and lane pricing included before you commit.`)}
      <div className="mb-3">
        <BlindRepackToggle enabled={blindRepack} onChange={setBlindRepack} size="small" />
      </div>
      <div className="grid lg:grid-cols-[1fr_320px] gap-4">
        <div className="space-y-3">
          {lines.map(line => (
            <div key={line.pick.id} className="glass-card rounded-xl p-3.5 flex flex-wrap items-center gap-3">
              <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-maroon-700/60 to-slateblue-600/40 flex items-center justify-center">
                <Package className="w-5 h-5 text-white/70" />
              </div>
              <div className="flex-1 min-w-[150px]">
                <div className="text-sm font-semibold">{line.pick.name}</div>
                <div className="text-[11px] text-slate-400">{line.pick.flag} {line.pick.hub} · {line.pick.sub}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => setQty(prev => ({ ...prev, [line.pick.id]: Math.max(1, line.quantity - 5) }))} className="w-7 h-7 rounded-md border border-glassborder text-sm">−</button>
                <span className="w-10 text-center text-sm font-semibold">{line.quantity}</span>
                <button onClick={() => setQty(prev => ({ ...prev, [line.pick.id]: line.quantity + 5 }))} className="w-7 h-7 rounded-md border border-glassborder text-sm">+</button>
              </div>
              <div className="text-right min-w-[80px]">
                <div className="text-sm font-bold">{usd(line.total)}</div>
                <div className="text-[10px] text-slate-500">{usd(line.pick.cost)} / unit</div>
              </div>
            </div>
          ))}
        </div>
        <div className="glass-card rounded-xl p-4 h-fit">
          <div className="text-sm font-semibold mb-3 flex items-center gap-2"><ShoppingCart className="w-4 h-4 text-maroon-500" /> Basket summary</div>
          <div className="space-y-1.5 text-[12px]">
            <div className="flex justify-between"><span className="text-slate-400">Goods (factory)</span><span>{usd(goods)}</span></div>
            <div className="flex justify-between"><span className="text-slate-400">Blind repack · 3PL</span><span>{usd(repack)}</span></div>
            {blindRepack && <div className="flex justify-between"><span className="text-slate-400">SafeDropship 3PL Blind Shield</span><span>{usd(blindFee)}</span></div>}
            <div className="flex justify-between"><span className="text-slate-400">Express lanes</span><span>{usd(lanes)}</span></div>
            <div className="flex justify-between border-t border-glassborder pt-1.5 mt-1.5 font-bold text-sm"><span>Total</span><span>{usd(total)}</span></div>
          </div>
          <div className="mt-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-[10.5px] text-emerald-300 flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0" /> Dual-language blind lock is sent to every supplier automatically on commit.
          </div>
          <button onClick={() => { openCalculator('sd-express') }} className="mt-2 w-full py-2 rounded-lg border border-glassborder text-[11px] font-semibold hover:bg-white/5">Re-price lane</button>
          <button onClick={() => notify(`Order committed · ${usd(total)} · blind lock sent in native + English`)} className="mt-2 w-full py-2.5 rounded-lg maroon-btn text-white text-xs font-bold">Place blind-safe order</button>
        </div>
      </div>
    </div>
  )
}

const services = [
  { name: 'Prep Warehouse', icon: Warehouse, price: '$0.35 / unit', capacity: '18,400 units / day', sla: 'Same-day inbound scan', copy: 'Receive, inspect, poly-bag and re-label. Supplier invoices and promo inserts removed on every unit.' },
  { name: 'Blind Packaging', icon: Package, price: '$0.28 / unit', capacity: '12,900 parcels / day', sla: '24h dispatch', copy: 'Neutral cartons, no logo tape, no price sheet. Amazon, eBay, Etsy and Flipkart policy-safe.' },
  { name: 'FBA Prep', icon: Boxes, price: '$0.55 / unit', capacity: '6,200 units / day', sla: '48h to FBA dock', copy: 'FNSKU labelling, carton weight and size compliance, and shipment plans straight into Seller Central.' },
]

export function ServicesView({ notify }: { notify: (m: string) => void }) {
  return (
    <div>
      {head('Services · 3PL, Blind Packaging & FBA Prep', 'Our own prep hubs in Shenzhen, Yiwu and Tiruppur handle every compliance step before the parcel leaves.')}
      <div className="grid md:grid-cols-3 gap-4">
        {services.map(service => {
          const Icon = service.icon
          return (
            <div key={service.name} className="glass-card rounded-xl p-4 flex flex-col">
              <Icon className="w-5 h-5 text-maroon-500 mb-2.5" />
              <div className="text-sm font-bold">{service.name}</div>
              <div className="text-[11px] text-slate-400 mt-1 leading-relaxed flex-1">{service.copy}</div>
              <div className="mt-3 space-y-1 text-[11px]">
                <div className="flex justify-between"><span className="text-slate-500">Rate</span><span className="font-semibold">{service.price}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Capacity</span><span>{service.capacity}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">SLA</span><span className="text-emerald-400">{service.sla}</span></div>
              </div>
              <button onClick={() => notify(`${service.name} booked · first slot tomorrow 08:00`)} className="mt-3 w-full py-2 rounded-lg maroon-btn text-white text-xs font-semibold">Book capacity</button>
            </div>
          )
        })}
      </div>
      <div className="glass-card rounded-xl p-4 mt-4">
        <div className="text-sm font-semibold mb-2 flex items-center gap-2"><Truck className="w-4 h-4 text-slateblue-500" /> Today at the hub</div>
        <div className="grid sm:grid-cols-4 gap-3 text-[11px]">
          {[['Inbound scanned', '4,182 units'], ['Blind repacked', '3,904 parcels'], ['FNSKU labelled', '1,260 units'], ['Dispatched', '3,771 parcels']].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-navy-950/50 border border-glassborder p-2.5">
              <div className="text-slate-500 text-[10px] uppercase tracking-wide">{label}</div>
              <div className="font-bold text-sm mt-0.5">{value}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function AppsView({ notify }: { notify: (m: string) => void }) {
  const { plan, requestUpgrade } = usePlan()
  const { stores, products } = useStore()
  const [connections, setConnections] = useState<AppConnection[]>([])
  const [loading, setLoading] = useState(true)
  const [modalApp, setModalApp] = useState<AppDefinition | null>(null)
  const [importedIds, setImportedIds] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    getConnectedApps()
      .then(items => { if (!cancelled) setConnections(items) })
      .catch(() => { /* offline fallback */ })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const connectionFor = (appId: AppId) => connections.find(item => item.appId === appId)
  const amazon = connectionFor('amazon-us')
  const amazonStorefront = appDefinition('amazon-us')?.storefront ?? 'Amazon US'
  const connectedStoreCount = connections.filter(item => item.kind === 'store').length

  const openApp = (app: AppDefinition) => {
    const connection = connectionFor(app.id)
    if (!connection && app.kind === 'store' && plan.maxStores !== null && connectedStoreCount >= plan.maxStores) {
      requestUpgrade(`The ${plan.name} plan allows ${plan.maxStores} store${plan.maxStores === 1 ? '' : 's'}. Upgrade to connect ${app.name}.`)
      return
    }
    setModalApp(app)
  }

  const handleSaved = (connection: AppConnection) => {
    setConnections(prev => [...prev.filter(item => item.appId !== connection.appId), connection])
    setModalApp(null)
    notify(`${connection.name} connected · saved to Firestore`)
  }

  const handleDisconnect = async (app: AppDefinition) => {
    const next = await disconnectApp(app.id)
    setConnections(next)
    notify(`${app.name} disconnected`)
  }

  const importFrom = (app: AppDefinition) => {
    if (plan.maxProducts !== null && products.length >= plan.maxProducts) {
      requestUpgrade(`The ${plan.name} plan allows ${plan.maxProducts.toLocaleString()} products. Upgrade to import more listings.`)
      return
    }
    const picks = catalog.filter(product => product.origin.hub === app.supplierHub).slice(0, 3)
    if (picks.length === 0) { notify(`No importable products found for ${app.name}`); return }
    const createdIds = picks.map((product, index) => apiService.products.create({
      ...product,
      id: `imp-${app.id}-${Date.now()}-${index}`,
      listedAt: 'just now',
      active: true,
      channels: [],
    }).id)
    setImportedIds(prev => [...createdIds, ...prev])
    notify(`${createdIds.length} products imported from ${app.name}`)
  }

  const pushToAmazon = (productId: string) => {
    if (!amazon) { notify('Connect Amazon US first to push products'); return }
    const product = products.find(item => item.id === productId)
    if (!product) return
    const added = apiService.products.cloneToStores(productId, [amazonStorefront], product.price)
    const amzStore = stores.find(store => store.id === 'amz-us')
    if (amzStore && !amzStore.connected) apiService.stores.toggle('amz-us')
    notify(added.length > 0 ? `${product.name} pushed to ${amazonStorefront}` : `${product.name} is already live on ${amazonStorefront}`)
  }

  const importedProducts = importedIds
    .map(id => products.find(product => product.id === id))
    .filter((product): product is NonNullable<typeof product> => Boolean(product))
  const supplierApps = APP_DEFINITIONS.filter(app => app.kind === 'supplier')

  return (
    <div className="space-y-5">
      {head('Apps & Integrations', 'Install a channel or supplier app, connect it to your account, then import products and push them to your store.')}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {APP_DEFINITIONS.map(app => {
          const connection = connectionFor(app.id)
          return (
            <div key={app.id} className={`glass-card rounded-xl p-4 ${connection ? 'border-emerald-500/40' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold"><Plug className="w-4 h-4 text-maroon-500" /> {app.name}</div>
                {connection
                  ? <span className="text-[9.5px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> Connected</span>
                  : <span className="text-[9.5px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-slateblue-600/20 border border-slateblue-500/30 text-slate-200">{app.tag}</span>}
              </div>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">{app.desc}</p>
              {connection ? (
                <div className="mt-2 text-[10px] text-slate-400 truncate">{app.kind === 'store' ? 'Store' : 'Supplier'} · {connection.account} · {connection.method === 'oauth' ? 'OAuth linked' : 'Managed by SafeDropship'}</div>
              ) : (
                <div className="mt-2 text-[10px] text-slate-500">{loading ? 'Checking connection…' : 'Not connected'}</div>
              )}
              <div className="mt-3 flex gap-2">
                <button onClick={() => openApp(app)} className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${connection ? 'border border-glassborder hover:bg-white/5' : 'maroon-btn text-white'}`}>
                  {connection ? 'Manage connection' : <><Zap className="w-3.5 h-3.5" /> Install app</>}
                </button>
                {connection && (
                  <button onClick={() => { void handleDisconnect(app) }} className="px-3 py-2 rounded-lg border border-red-500/40 text-red-300 text-xs font-semibold hover:bg-red-500/10">
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold flex items-center gap-2 mb-1"><Boxes className="w-4 h-4 text-maroon-500" /> Supplier Import Center</div>
        <div className="text-xs text-slate-400 mb-4">Import catalog products from a connected supplier, then push them to your connected Amazon store.</div>
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {supplierApps.map(app => {
            const connection = connectionFor(app.id)
            return (
              <div key={app.id} className={`rounded-lg border p-3 ${connection ? 'bg-navy-900/50 border-glassborder' : 'bg-navy-950/40 border-glassborder/60'}`}>
                <div className="text-xs font-semibold flex items-center justify-between gap-2">
                  {app.name}
                  <span className={`text-[9.5px] font-bold ${connection ? 'text-emerald-400' : 'text-slate-500'}`}>{connection ? 'Connected' : 'Not connected'}</span>
                </div>
                <button
                  onClick={() => connection ? importFrom(app) : openApp(app)}
                  className={`mt-2 w-full py-2 rounded-lg text-[11px] font-semibold ${connection ? 'maroon-btn text-white' : 'border border-glassborder hover:bg-white/5'}`}
                >
                  {connection ? 'Import products' : 'Connect to import'}
                </button>
              </div>
            )
          })}
        </div>

        {importedProducts.length > 0 && (
          <div className="mt-4 space-y-2">
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Recently imported</div>
            {importedProducts.map(product => (
              <div key={product.id} className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-navy-900/50 border border-glassborder">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{product.name}</div>
                  <div className="text-[10px] text-slate-500">{product.sku} · {product.origin.hub} · ${product.cost.toFixed(2)} cost</div>
                </div>
                <span className={`text-[10px] font-bold ${product.channels.some(channel => channel.marketplace === 'Amazon US') ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {product.channels.some(channel => channel.marketplace === 'Amazon US') ? 'Live on Amazon US' : 'Not pushed'}
                </span>
                <button
                  onClick={() => pushToAmazon(product.id)}
                  className="px-3 py-1.5 rounded-lg border border-slateblue-500/40 bg-slateblue-600/15 text-slateblue-500 text-[11px] font-semibold hover:bg-slateblue-600/25"
                >
                  Push to Amazon
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {modalApp && (
        <AppConnectionModal
          app={modalApp}
          existing={connectionFor(modalApp.id)}
          onClose={() => setModalApp(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}
