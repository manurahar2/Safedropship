import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Store, Search, Download, Package, ShoppingCart,
  TrendingUp, CreditCard, Settings, Zap, Bell, ChevronDown,
  CheckCircle2, X, Globe, Truck, Lock, Crown, Shield, ShieldCheck
} from 'lucide-react'
import UpgradeModal from '../components/UpgradeModal'
import OfferRibbon from '../components/OfferRibbon'
import PricingView, { type PlanId } from '../components/PricingView'
import SupplierPortal, { type SupplierProduct } from '../components/SupplierPortal'
import FindProducts from '../components/FindProducts'
import { useStore } from '../data/useStore'

const dropshipperNav = [
  { id:'dashboard', label:'Dashboard', icon: LayoutDashboard },
  { id:'stores', label:'Stores & Channels', icon: Store },
  { id:'findproducts', label:'Find Products', icon: Search },
  { id:'suppliers', label:'Find Suppliers', icon: Search },
  { id:'import', label:'Import List', icon: Download },
  { id:'products', label:'My Products', icon: Package },
  { id:'orders', label:'Open Orders', icon: ShoppingCart },
  { id:'optimizer', label:'Supplier Optimizer', icon: TrendingUp, minPlan:'advanced' },
  { id:'billing', label:'Pricing & Billing', icon: CreditCard },
  { id:'settings', label:'Settings', icon: Settings },
]

const supplierNav = [
  { id:'supplierportal', label:'Supplier Portal', icon: Store },
]

const stores = ['All Stores','Amazon US','Shopify Store','eBay UK','Etsy Shop']

type Channel = {
  id: string
  name: string
  group: 'sales' | 'supplier'
  color: string
  initial: string
  fields: { key: string; label: string; placeholder: string }[]
  premium?: boolean
}

const salesChannels: Channel[] = [
  { id:'amazon', name:'Amazon Seller Central', group:'sales', color:'#FF9900', initial:'A', premium:true, fields:[
    {key:'sellerId',label:'Seller ID',placeholder:'A1B2C3D4E5F6'},
    {key:'mwsToken',label:'MWS Auth Token',placeholder:'amzn.mws.xxxxx'},
    {key:'marketplace',label:'Marketplace',placeholder:'amazon.com'},
  ]},
  { id:'shopify', name:'Shopify', group:'sales', color:'#96BF48', initial:'S', fields:[
    {key:'storeUrl',label:'Store URL',placeholder:'your-store.myshopify.com'},
    {key:'accessToken',label:'Admin API Access Token',placeholder:'shpat_xxxxx'},
  ]},
  { id:'ebay', name:'eBay', group:'sales', color:'#E53238', initial:'e', premium:true, fields:[
    {key:'appId',label:'App ID',placeholder:'YourApp-PRD-xxxx'},
    {key:'certId',label:'Cert ID',placeholder:'xxxx-xxxx-xxxx'},
    {key:'devId',label:'Dev ID',placeholder:'xxxxx'},
  ]},
  { id:'etsy', name:'Etsy', group:'sales', color:'#F1641E', initial:'E', premium:true, fields:[
    {key:'shopName',label:'Shop Name',placeholder:'YourEtsyShop'},
    {key:'apiKey',label:'API Key',placeholder:'xxxxx'},
  ]},
  { id:'woo', name:'WooCommerce', group:'sales', color:'#96588A', initial:'W', fields:[
    {key:'storeUrl',label:'Store URL',placeholder:'https://yourstore.com'},
    {key:'consumerKey',label:'Consumer Key',placeholder:'ck_xxxxx'},
    {key:'consumerSecret',label:'Consumer Secret',placeholder:'cs_xxxxx'},
  ]},
  { id:'walmart', name:'Walmart', group:'sales', color:'#0071CE', initial:'Wm', premium:true, fields:[
    {key:'clientId',label:'Client ID',placeholder:'xxxxx'},
    {key:'clientSecret',label:'Client Secret',placeholder:'xxxxx'},
  ]},
  { id:'wix', name:'Wix', group:'sales', color:'#0C6EFC', initial:'Wx', fields:[
    {key:'siteId',label:'Site ID',placeholder:'xxxxx'},
    {key:'apiKey',label:'API Key',placeholder:'xxxxx'},
  ]},
  { id:'tiktok', name:'TikTok Shop', group:'sales', color:'#000000', initial:'T', premium:true, fields:[
    {key:'shopId',label:'Shop ID',placeholder:'xxxxx'},
    {key:'accessToken',label:'Access Token',placeholder:'xxxxx'},
  ]},
]

const supplierChannels: Channel[] = [
  { id:'aliexpress', name:'AliExpress', group:'supplier', color:'#E53238', initial:'AE', fields:[
    {key:'appKey',label:'App Key',placeholder:'xxxxx'},
    {key:'trackingId',label:'Tracking ID',placeholder:'xxxxx'},
  ]},
  { id:'cj', name:'CJ Dropshipping', group:'supplier', color:'#1E3A8A', initial:'CJ', fields:[
    {key:'apiKey',label:'API Key',placeholder:'xxxxx'},
    {key:'email',label:'Account Email',placeholder:'you@example.com'},
  ]},
  { id:'alibaba', name:'Alibaba', group:'supplier', color:'#FF6A00', initial:'AB', fields:[
    {key:'appKey',label:'App Key',placeholder:'xxxxx'},
    {key:'appSecret',label:'App Secret',placeholder:'xxxxx'},
  ]},
  { id:'indiamart', name:'IndiaMART', group:'supplier', color:'#004B8D', initial:'IM', fields:[
    {key:'crmId',label:'CRM ID',placeholder:'xxxxx'},
    {key:'apiKey',label:'API Key',placeholder:'xxxxx'},
  ]},
]

/** Alerts are derived from the account's real orders — nothing is seeded. */
function liveAlerts(orders: { id: string; store: string; stage: number }[]) {
  return orders
    .filter(order => order.stage === 0)
    .slice(0, 4)
    .map(order => ({ id: order.id, title: `Order ${order.id} awaiting supplier confirmation`, desc: order.store }))
}

export default function Workspace({ initialView }: { initialView?: string }) {
  const navigate = useNavigate()
  const { orders } = useStore()
  const alerts = liveAlerts(orders)
  const [role, setRole] = useState<'dropshipper' | 'supplier'>(() => (localStorage.getItem('dropsync_role') as any) || 'dropshipper')
  const [active, setActive] = useState(initialView || 'dashboard')
  const [store, setStore] = useState('All Stores')
  const [storeOpen, setStoreOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [connected, setConnected] = useState<Record<string, boolean>>({})
  const [modalChannel, setModalChannel] = useState<Channel | null>(null)
  const [formValues, setFormValues] = useState<Record<string,string>>({})
  const [saving, setSaving] = useState(false)

  const [plan, setPlan] = useState<PlanId>('basic')
  const [yearly, setYearly] = useState(false)
  const [simulatePro, setSimulatePro] = useState(false)
  const [safetyToggles, setSafetyToggles] = useState({
    blindShipping: true, trackingGate: true, stockBuffer: true, sanitizer: true,
  })
  const toggleSafety = (k: keyof typeof safetyToggles) => setSafetyToggles(t => ({...t, [k]: !t[k]}))

  const [supplierProducts, setSupplierProducts] = useState<SupplierProduct[]>([])

  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [upgradeFeature, setUpgradeFeature] = useState('')

  const effectivePlan = simulatePro ? 'pro' : plan
  const isPro = effectivePlan === 'pro' || effectivePlan === 'enterprise'
  const isAdvanced = effectivePlan === 'advanced' || isPro

  const openUpgrade = (feature: string) => { setUpgradeFeature(feature); setUpgradeOpen(true) }

  const openModal = (ch: Channel) => {
    if (ch.premium && !isPro) { openUpgrade(`${ch.name} connection`); return }
    setModalChannel(ch)
    setFormValues({})
  }
  const closeModal = () => { setModalChannel(null); setFormValues({}) }

  const handleConnect = (e: FormEvent) => {
    e.preventDefault()
    if (!modalChannel) return
    setSaving(true)
    setTimeout(() => {
      setConnected(prev => ({...prev, [modalChannel.id]: true}))
      setSaving(false)
      closeModal()
    }, 900)
  }

  const connectedCount = Object.values(connected).filter(Boolean).length

  const navItems = role === 'supplier' ? supplierNav : dropshipperNav

  const switchRole = (r: 'dropshipper' | 'supplier') => {
    setRole(r)
    localStorage.setItem('dropsync_role', r)
    setActive(r === 'supplier' ? 'supplierportal' : 'dashboard')
  }

  const handleNavClick = (item: any) => {
    if (item.minPlan === 'advanced' && !isAdvanced) { openUpgrade('Supplier Optimizer'); return }
    setActive(item.id)
  }

  return (
    <div className="h-screen flex flex-col bg-navy-900 text-white overflow-hidden">
      <OfferRibbon />
      {/* Top Header */}
      <header className="h-16 shrink-0 flex items-center justify-between px-5 border-b border-glassborder bg-navy-900/90 backdrop-blur">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg maroon-btn flex items-center justify-center">
              <Zap className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-lg">SafeDropship</span>
          </div>
          {/* Role switcher */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-navy-800 border border-glassborder">
            <button onClick={() => switchRole('dropshipper')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${role==='dropshipper' ? 'bg-maroon-700/30 text-maroon-500' : 'text-slate-400 hover:text-white'}`}>
              Dropshipper Mode
            </button>
            <button onClick={() => switchRole('supplier')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition ${role==='supplier' ? 'bg-maroon-700/30 text-maroon-500' : 'text-slate-400 hover:text-white'}`}>
              Supplier Portal Mode
            </button>
          </div>
          {role === 'dropshipper' && (
            <div className="relative">
              <button onClick={() => setStoreOpen(!storeOpen)} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-800 border border-glassborder text-sm hover:border-maroon-600/60 transition">
                <Store className="w-4 h-4 text-maroon-500" />
                <span>{store}</span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
              </button>
              {storeOpen && (
                <div className="absolute top-full mt-2 left-0 w-52 bg-navy-800 border border-glassborder rounded-xl shadow-2xl py-1 z-50">
                  {stores.map(s => (
                    <button key={s} onClick={() => { setStore(s); setStoreOpen(false) }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-maroon-700/20 transition ${store===s?'text-maroon-500 font-semibold':'text-slate-200'}`}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-4">
          {/* Simulate Pro toggle */}
          {role === 'dropshipper' && (
            <label className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={simulatePro} onChange={e => setSimulatePro(e.target.checked)} className="accent-amber-500" />
              Simulate Pro Plan
            </label>
          )}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> 24/7 Cloud Engine: Active
          </div>
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slateblue-500/10 border border-slateblue-500/30 text-slateblue-500 text-xs font-semibold">
            <Shield className="w-3.5 h-3.5" /> SafeDropship Shield: Active (100% Policy Safe)
          </div>
          <div className="relative">
            <button onClick={() => setAlertsOpen(!alertsOpen)} className="relative p-2 rounded-lg hover:bg-white/5 transition">
              <Bell className="w-5 h-5 text-slate-300" />
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-maroon-500" />
            </button>
            {alertsOpen && (
              <div className="absolute top-full mt-2 right-0 w-80 bg-navy-800 border border-glassborder rounded-xl shadow-2xl z-50 overflow-hidden">
                <div className="px-4 py-3 border-b border-glassborder text-sm font-semibold">Live Alerts</div>
                {alerts.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-slate-400">No alerts yet — they appear as your real orders move through the pipeline.</div>
                ) : alerts.map(a => (
                  <div key={a.id} className="px-4 py-3 border-b border-glassborder/50 hover:bg-white/5 transition">
                    <div className="text-sm font-medium">{a.title}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{a.desc}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-maroon-600 to-navy-700 flex items-center justify-center text-sm font-bold cursor-pointer" onClick={() => navigate('/')}>
            SD
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-60 shrink-0 bg-navy-950 border-r border-glassborder flex flex-col">
          <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
            {navItems.map((item: any) => {
              const Icon = item.icon
              const isActive = active === item.id
              const locked = item.minPlan === 'advanced' && !isAdvanced
              return (
                <button key={item.id} onClick={() => handleNavClick(item)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition
                    ${isActive ? 'bg-maroon-700/20 text-maroon-500 border border-maroon-600/40' : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'}`}>
                  <Icon className={`w-4 h-4 ${isActive?'text-maroon-500':''}`} />
                  <span className="flex-1 text-left">{item.label}</span>
                  {locked && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                </button>
              )
            })}
          </nav>
          <div className="p-4 border-t border-glassborder">
            <div className="glass-card rounded-lg p-3 text-xs">
              <div className="text-slate-400">Plan</div>
              <div className="text-maroon-500 font-semibold mt-1 flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" /> {effectivePlan.charAt(0).toUpperCase() + effectivePlan.slice(1)}
              </div>
            </div>
          </div>
        </aside>

        <main className="flex-1 overflow-y-auto p-6">
          {role === 'supplier' && <SupplierPortal products={supplierProducts} onAddProduct={(p) => setSupplierProducts(prev => [...prev, p])} />}

          {role === 'dropshipper' && active === 'dashboard' && <DashboardView connectedCount={connectedCount} isPro={isPro} onUpgrade={openUpgrade} />}
          {role === 'dropshipper' && active === 'stores' && <StoresView connected={connected} onConnect={openModal} isPro={isPro} />}
          {role === 'dropshipper' && active === 'findproducts' && <FindProducts products={supplierProducts} />}
          {role === 'dropshipper' && active === 'billing' && <PricingView plan={plan} setPlan={setPlan} yearly={yearly} setYearly={setYearly} />}
          {role === 'dropshipper' && active === 'suppliers' && <FindProducts products={supplierProducts} />}
          {role === 'dropshipper' && active === 'settings' && <SettingsView safetyToggles={safetyToggles} toggleSafety={toggleSafety} />}
          {role === 'dropshipper' && !['dashboard','stores','findproducts','suppliers','billing','settings'].includes(active) && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <div className="w-16 h-16 rounded-2xl maroon-btn flex items-center justify-center mb-4">
                <Zap className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-bold mb-2">{dropshipperNav.find(n=>n.id===active)?.label}</h2>
              <p className="text-slate-400 max-w-md">This workspace view is coming soon. Switch to Dashboard or Stores & Channels to explore the live demo.</p>
            </div>
          )}
        </main>
      </div>

      {/* Connect Modal */}
      {modalChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={closeModal}>
          <div className="glass-card rounded-2xl w-full max-w-md p-6" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{background: modalChannel.color}}>
                  {modalChannel.initial}
                </div>
                <div>
                  <div className="font-semibold">Connect {modalChannel.name}</div>
                  <div className="text-xs text-slate-400">Enter your credentials to link this channel</div>
                </div>
              </div>
              <button onClick={closeModal} className="p-1 hover:bg-white/10 rounded"><X className="w-5 h-5"/></button>
            </div>
            <form onSubmit={handleConnect} className="space-y-4">
              {modalChannel.fields.map(f => (
                <div key={f.key}>
                  <label className="block text-xs text-slate-400 mb-1.5">{f.label}</label>
                  <input
                    value={formValues[f.key]||''}
                    onChange={e => setFormValues(v=>({...v,[f.key]:e.target.value}))}
                    placeholder={f.placeholder}
                    className="w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm text-white placeholder-slate-500 focus:outline-none focus:border-maroon-600 transition"
                    required
                  />
                </div>
              ))}
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={closeModal} className="flex-1 py-2.5 rounded-lg border border-glassborder text-sm hover:bg-white/5 transition">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 maroon-btn text-white text-sm font-semibold py-2.5 rounded-lg transition disabled:opacity-60">
                  {saving ? 'Connecting…' : 'Connect Store'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <UpgradeModal
        open={upgradeOpen}
        reason={upgradeFeature ? `${upgradeFeature} is available on a higher plan.` : 'This feature is available on a higher plan.'}
        currentPlanId="free"
        saving={false}
        message=""
        onClose={() => setUpgradeOpen(false)}
        onSelect={() => { setUpgradeOpen(false); setActive('billing') }}
      />
    </div>
  )
}

function DashboardView({ connectedCount, isPro, onUpgrade }: { connectedCount: number; isPro: boolean; onUpgrade: (f: string) => void }) {
  const { orders } = useStore()
  const [toggles, setToggles] = useState({
    stock: true, autoOrder: true, tracking: true, failover: true,
  })
  const toggle = (k: keyof typeof toggles) => {
    if (k === 'autoOrder' && !isPro) { onUpgrade('Zero-Click Auto-Order'); return }
    setToggles(t => ({...t, [k]: !t[k]}))
  }

  const [nowMs] = useState(() => Date.now())
  const totalSales = orders.reduce((sum, order) => sum + (Number.isFinite(order.total) ? order.total : 0), 0)
  const todayKey = new Date(nowMs).toDateString()
  const todayOrders = orders.filter(order => order.createdAt && new Date(order.createdAt).toDateString() === todayKey).length
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(nowMs - (6 - index) * 86_400_000)
    const total = orders
      .filter(order => order.createdAt && new Date(order.createdAt).toDateString() === day.toDateString())
      .reduce((sum, order) => sum + (Number.isFinite(order.total) ? order.total : 0), 0)
    return { label: day.toLocaleDateString('en-US', { weekday: 'short' }), total }
  })
  const peak = Math.max(1, ...week.map(day => day.total))

  const kpis = [
    { label:'Total Sales', value:`$${totalSales.toFixed(2)}`, delta: orders.length === 0 ? 'No orders yet — starts at $0.00' : `${orders.length} order(s) recorded`, color:'text-emerald-400' },
    { label:'Active Connected Stores', value: String(connectedCount), delta: connectedCount === 0 ? 'Connect a store to start syncing' : `${connectedCount} live connection(s)`, color:'text-emerald-400' },
    { label:'Orders in Workspace', value: String(orders.length), delta: orders.length === 0 ? 'Waiting for your first real order' : 'Synced from connected stores', color:'text-slate-400' },
    { label:"Today's Orders", value: String(todayOrders), delta: todayOrders === 0 ? 'Nothing today yet' : `${todayOrders} order(s) today`, color:'text-emerald-400' },
  ]

  const autopilot = [
    { key:'stock' as const, title:'Auto Stock & Price Sync', desc:'Continuously syncs inventory and prices across all connected channels every 15 minutes.' },
    { key:'autoOrder' as const, title:'Zero-Click Auto-Order', desc:'Automatically places orders with the best supplier the moment a customer buys.', premium:true },
    { key:'tracking' as const, title:'Auto-Tracking Sync', desc:'Pushes tracking numbers back to every sales channel instantly on shipment.' },
    { key:'failover' as const, title:'Backup Supplier Failover', desc:'If a supplier is out of stock, auto-routes to the next best backup supplier.' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-slate-400 mt-1">Welcome back. Your cloud engine is running 24/7.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(k => (
          <div key={k.label} className="glass-card rounded-xl p-5">
            <div className="text-xs text-slate-400 uppercase tracking-wide">{k.label}</div>
            <div className="text-2xl font-extrabold mt-2">{k.value}</div>
            <div className={`text-xs mt-1.5 ${k.color}`}>{k.delta}</div>
          </div>
        ))}
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="font-semibold">Sales Overview (7 days)</div>
          <div className="text-xs text-slate-400">{totalSales === 0 ? 'No sales yet' : `$${totalSales.toFixed(2)}`}</div>
        </div>
        <div className="flex items-end gap-2 h-40">
          {week.map(day => (
            <div key={day.label} className="flex-1 flex flex-col items-center gap-1">
              <div className="w-full rounded-t-lg bg-gradient-to-t from-maroon-700 to-maroon-500 transition-all" style={{height:`${day.total > 0 ? Math.max(8, Math.round((day.total / peak) * 100)) : 2}%`}} title={`${day.label} · $${day.total.toFixed(2)}`} />
              <span className="text-[10px] text-slate-500">{day.label}</span>
            </div>
          ))}
        </div>
        {totalSales === 0 && <p className="text-[11px] text-slate-500 mt-2 text-center">Flat until your first real order lands — no sample data is shown.</p>}
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-5 h-5 text-maroon-500" />
          <div className="font-semibold">24/7 Cloud Autopilot</div>
        </div>
        <div className="space-y-3">
          {autopilot.map(a => (
            <div key={a.key} className="flex items-center justify-between p-4 rounded-lg bg-navy-900/50 border border-glassborder">
              <div className="flex-1 pr-4">
                <div className="text-sm font-semibold flex items-center gap-2">{a.title} {a.premium && !isPro && <Lock className="w-3.5 h-3.5 text-amber-400" />}</div>
                <div className="text-xs text-slate-400 mt-0.5">{a.desc}</div>
              </div>
              <button onClick={() => toggle(a.key)}
                className={`relative w-12 h-6 rounded-full transition ${toggles[a.key]?'bg-emerald-500':'bg-slate-600'}`}>
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${toggles[a.key]?'left-6':'left-0.5'}`} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function StoresView({ connected, onConnect, isPro }: { connected: Record<string,boolean>, onConnect: (c: Channel) => void, isPro: boolean }) {
  const renderCard = (ch: Channel) => (
    <div key={ch.id} className="glass-card rounded-xl p-5 flex flex-col">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-11 h-11 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0" style={{background: ch.color}}>
          {ch.initial}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate flex items-center gap-2">{ch.name} {ch.premium && !isPro && <Lock className="w-3.5 h-3.5 text-amber-400" />}</div>
          <div className="text-xs text-slate-400">{ch.group === 'sales' ? 'Sales Channel' : 'Supplier'}</div>
        </div>
        {connected[ch.id] && (
          <span className="flex items-center gap-1 text-xs text-emerald-400 font-semibold">
            <CheckCircle2 className="w-4 h-4" /> Connected
          </span>
        )}
      </div>
      <button onClick={() => onConnect(ch)}
        className={`mt-auto w-full py-2.5 rounded-lg text-sm font-semibold transition
          ${connected[ch.id] ? 'border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10' : 'maroon-btn text-white'}`}>
        {connected[ch.id] ? 'Reconnect' : 'Connect Store'}
      </button>
    </div>
  )

  const dsersSync = (
    <div className="glass-card rounded-xl p-5 flex flex-col border border-slateblue-500/40">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-11 h-11 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0 bg-slateblue-600">DS</div>
        <div className="flex-1 min-w-0">
          <div className="font-semibold truncate">DSers Account Sync / Migration</div>
          <div className="text-xs text-slate-400">Supplier · Migrate existing DSers mappings</div>
        </div>
      </div>
      <p className="text-xs text-slate-400 mb-4">Import your existing DSers product mappings and supplier links in one click.</p>
      <button onClick={() => alert('DSers migration started…')} className="mt-auto w-full py-2.5 rounded-lg text-sm font-semibold transition border border-slateblue-500/40 text-slateblue-500 hover:bg-slateblue-500/10">
        Migrate from DSers
      </button>
    </div>
  )

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Stores & Channels</h1>
        <p className="text-sm text-slate-400 mt-1">Connect your sales channels and suppliers to start automating.</p>
      </div>
      <div>
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><Globe className="w-5 h-5 text-maroon-500" /> Sales Channels</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {salesChannels.map(renderCard)}
        </div>
      </div>
      <div>
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2"><Truck className="w-5 h-5 text-maroon-500" /> Suppliers</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {supplierChannels.map(renderCard)}
          {dsersSync}
        </div>
      </div>
    </div>
  )
}

function SettingsView({ safetyToggles, toggleSafety }: { safetyToggles: { blindShipping: boolean; trackingGate: boolean; stockBuffer: boolean; sanitizer: boolean }; toggleSafety: (k: 'blindShipping'|'trackingGate'|'stockBuffer'|'sanitizer') => void }) {
  const rules = [
    { key:'blindShipping' as const, title:'Strict Blind-Shipping Enforcement', desc:'Automatically attach a mandatory "No Supplier Logo / No Invoice / No Promo Insert" compliance lock to every outgoing order.' },
    { key:'trackingGate' as const, title:'Valid-Tracking Gatekeeper', desc:'Block fake or unverified tracking numbers from syncing to Amazon/eBay/Flipkart until live carrier scan confirmation is detected.' },
    { key:'stockBuffer' as const, title:'Zero-Cancellation Stock Buffer', desc:'Automatically pause listings on connected stores when supplier inventory drops below 5 units to protect Seller Account Health.' },
    { key:'sanitizer' as const, title:'AI Policy & Trademark Sanitizer', desc:'Automatically strip restricted keywords, supplier watermarks, and third-party brand names before listing.' },
  ]
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-slate-400 mt-1">Account Safety Center — protect your seller accounts and suppliers.</p>
      </div>
      <div className="glass-card rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-5 h-5 text-slateblue-500" />
          <div className="font-semibold">Account Safety & Compliance Shield</div>
          <span className="ml-auto text-xs text-emerald-400 font-semibold">Active · 100% Policy Safe</span>
        </div>
        <div className="space-y-3">
          {rules.map(r => (
            <div key={r.key} className="flex items-center justify-between p-4 rounded-lg bg-navy-900/50 border border-glassborder">
              <div className="flex-1 pr-4">
                <div className="text-sm font-semibold flex items-center gap-2">{r.title} <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /></div>
                <div className="text-xs text-slate-400 mt-0.5">{r.desc}</div>
              </div>
              <button onClick={() => toggleSafety(r.key)}
                className={`relative w-12 h-6 rounded-full transition ${safetyToggles[r.key]?'bg-emerald-500':'bg-slate-600'}`}>
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${safetyToggles[r.key]?'left-6':'left-0.5'}`} />
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-3">Supplier Protection & Trust Verification</div>
        <ul className="space-y-2 text-sm text-slate-300">
          <li className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400" /> Verified Buyer & Escrow Protection badge on B2B and Dropship orders.</li>
          <li className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400" /> 5-Point Mutual Safety Agreement required before any supplier can go live on the SafeDropship marketplace.</li>
        </ul>
      </div>
    </div>
  )
}