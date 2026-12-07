import { useState } from 'react'
import {
  ArrowRight, Brain, CalendarDays, ChevronLeft, ChevronRight, Coins, Copy, DollarSign,
  GraduationCap, Info, Play, Receipt, Scale, ShieldCheck, ShoppingBag, Sparkles, Ticket,
  TrendingUp, Truck, Wallet, type LucideIcon,
} from 'lucide-react'
import { usePremium } from './context'
import { useLiveFeed } from './live'
import { useStore } from '../data/useStore'
import { KEYS, useStored } from './store'
import TrendingGrid from './TrendingGrid'

const CHECK_ITEMS: { id: string; label: string; icon: LucideIcon; tone: string; target: string }[] = [
  { id: 'ticket', label: 'Ticket', icon: Ticket, tone: '#2563EB', target: 'ticket' },
  { id: 'disputes', label: 'Disputes', icon: Scale, tone: '#DC2626', target: 'disputes' },
  { id: 'undelivered', label: 'Undelivered Orders', icon: Truck, tone: '#D97706', target: 'undelivered' },
  { id: 'bills', label: 'Bills', icon: Receipt, tone: '#7C3AED', target: 'wallet' },
  { id: 'purchases', label: 'Store Purchases', icon: ShoppingBag, tone: '#059669', target: 'store-products' },
  { id: 'todo', label: 'To-do List', icon: ShieldCheck, tone: '#0EA5E9', target: 'activity' },
]

const AGENTS = [
  {
    name: 'Lina Zhou', title: 'Senior Sourcing Agent', price: 'Free', region: 'Shenzhen · 1688 specialist',
    bio: 'Nine years negotiating factory pricing for home and beauty brands. Quality audits on every batch.',
    skills: ['Quality Audit', 'Order Management', 'Factory Vetting'],
  },
  {
    name: 'Arjun Mehta', title: 'Mid-Level Sourcing Agent', price: '$500.00', region: 'Mumbai · apparel & textiles',
    bio: 'Builds private-label supply chains with verified Tiruppur and Surat mills. Low MOQ friendly.',
    skills: ['Private Label', 'Negotiation', 'Fulfillment Efficiency'],
  },
  {
    name: 'Sofia Rossi', title: 'Senior Sourcing Agent', price: '$500.00', region: 'Yiwu · EU compliance',
    bio: 'EU customs and packaging compliance expert. Handles CE documents and blind repack audits.',
    skills: ['EU Compliance', 'Custom Packaging', 'Blind Repack'],
  },
]

const STRATEGY = {
  'Operation Strategy': [
    { title: 'Find your first winning product', desc: 'Filter the trending feed by margin and market velocity, then validate demand before importing.', tag: '5 min read' },
    { title: 'Blind-shipping compliance checklist', desc: 'The exact packaging, invoice and label rules Amazon, eBay and Etsy enforce.', tag: 'Policy guide' },
    { title: 'Price for a 3× margin', desc: 'Set retail, shipping and ad spend so every order clears a healthy contribution margin.', tag: 'Calculator' },
  ],
  Videos: [
    { title: 'Store setup in 12 minutes', desc: 'Install a marketplace app, import your first product and publish it.', tag: '12:04' },
    { title: 'Supplier negotiation walkthrough', desc: 'How to ask a 1688 factory for tiered pricing and blind packaging.', tag: '08:36' },
    { title: 'Fulfilment centre tour', desc: 'Follow an order from inbound scan to a blind-labelled dispatch.', tag: '06:12' },
  ],
  'Our Services': [
    { title: '3PL Fulfillment', desc: 'Warehousing, pick-and-pack and carrier routing in Shenzhen, Yiwu and Tiruppur.', tag: 'From $0.35/unit' },
    { title: 'Custom Packaging', desc: 'Branded inserts and boxes with zero supplier branding, audited per batch.', tag: 'Design included' },
    { title: 'Quality Inspection', desc: 'AQL 2.5 inspection with photo evidence before goods leave the factory.', tag: '24h reports' },
  ],
} as const

/** HOME: workspace cards on the left, account rail on the right, trending below. */
export default function HomeView() {
  const { user, go, openInfo, fmt } = usePremium()
  const { orders } = useStore()
  const [tickets] = useStored<{ id: string }[]>(KEYS.tickets, [])
  const [imported] = useStored<{ id: string }[]>(KEYS.imported, [])
  const [cart] = useStored<{ qty: number }[]>(KEYS.cart, [])
  const [apps] = useStored<string[]>(KEYS.apps, [])
  const [tab, setTab] = useState<'Order Analysis' | 'Delivery Statistics'>('Order Analysis')
  const [strategyTab, setStrategyTab] = useState<keyof typeof STRATEGY>('Operation Strategy')
  const [agent, setAgent] = useState(0)

  const [today] = useState(() => new Date())
  const todayKey = today.toISOString().slice(0, 10)
  const todaysOrders = orders.filter(order => (order.createdAt ?? todayKey).slice(0, 10) === todayKey)
  const dailyTotal = todaysOrders.reduce((sum, order) => sum + order.total, 0)
  const saleAmount = orders.reduce((sum, order) => sum + order.total, 0)
  const avgOrder = todaysOrders.length ? dailyTotal / todaysOrders.length : 0
  const cogs = orders.reduce((sum, order) => sum + order.total * 0.38, 0)

  const counts: Record<string, number> = {
    ticket: tickets.length,
    disputes: 0,
    undelivered: orders.filter(order => order.stage < 3).length,
    bills: 0,
    purchases: imported.length,
    todo: Math.max(0, 5 - Math.min(5, [user ? 1 : 0, apps.length > 0 ? 1 : 0, imported.length > 0 ? 1 : 0, cart.length > 0 ? 1 : 0, orders.length > 0 ? 1 : 0].reduce((sum, value) => sum + value, 0))),
  }

  const days = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(today)
    date.setDate(today.getDate() - (6 - offset))
    const key = date.toISOString().slice(0, 10)
    const total = orders.filter(order => (order.createdAt ?? todayKey).slice(0, 10) === key).reduce((sum, order) => sum + order.total, 0)
    return { label: date.toLocaleDateString('en-US', { weekday: 'narrow' }), total }
  })
  const peak = Math.max(1, ...days.map(day => day.total))

  const delivered = orders.filter(order => order.stage === 3).length
  const inTransit = orders.filter(order => order.stage === 2).length
  const awaiting = orders.filter(order => order.stage < 2).length
  const deliveryRate = orders.length ? Math.round((delivered / orders.length) * 100) : 0

  const { items: livePicks, loading: picksLoading } = useLiveFeed()
  const hot = livePicks.slice(0, 4)

  return (
    <div className="space-y-5">
      <div className="grid gap-4 xl:grid-cols-[74%_26%]">
        {/* Main workspace */}
        <div className="min-w-0 space-y-4">
          {/* Check list */}
          <div className="sd-card p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">Check List</h2>
              <span className="text-[10px] text-slate-500">Live counts for your account</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {CHECK_ITEMS.map(item => {
                const Icon = item.icon
                return (
                  <button key={item.id} onClick={() => go(item.target)} className="group flex flex-col items-center gap-1 rounded-xl border border-slate-200 px-1 py-2.5 hover:border-[color:var(--sd-s)] hover:bg-slate-50">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: item.tone }}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-extrabold leading-none text-slate-900">{counts[item.id]}</span>
                    <span className="text-center text-[9px] font-semibold leading-tight text-slate-500">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Order analysis */}
          <div className="sd-card p-3.5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex rounded-lg bg-slate-100 p-0.5">
                {(['Order Analysis', 'Delivery Statistics'] as const).map(item => (
                  <button key={item} onClick={() => setTab(item)} className={`rounded-md px-3 py-1.5 text-[11px] font-bold ${tab === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                    {item}
                  </button>
                ))}
              </div>
              <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-500"><CalendarDays className="h-3.5 w-3.5" />{today.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
            </div>

            {tab === 'Order Analysis' ? (
              <div className="grid gap-3 lg:grid-cols-[1fr_1.15fr]">
                <div className="sd-hero relative overflow-hidden rounded-xl p-4 text-white">
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">Sale Amount</div>
                  <div className="mt-1 text-3xl font-extrabold">{fmt(saleAmount)}</div>
                  <div className="mt-0.5 text-[10px] text-white/60">{orders.length} order{orders.length === 1 ? '' : 's'} · updated live</div>
                  <div className="mt-3 flex h-20 items-end gap-1.5">
                    {days.map((day, index) => (
                      <div key={`${day.label}-${index}`} className="flex flex-1 flex-col items-center gap-1">
                        <div className="w-full rounded-t bg-white/80" style={{ height: `${Math.max(4, Math.round((day.total / peak) * 62))}px` }} />
                        <span className="text-[8px] text-white/60">{day.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Daily Orders', value: String(todaysOrders.length), note: 'Orders placed today', color: '#2563EB' },
                    { label: 'Daily Total Amount', value: fmt(dailyTotal), note: 'Revenue booked today', color: '#059669' },
                    { label: 'Daily Average Amount', value: fmt(avgOrder), note: 'Average order value today', color: '#D97706' },
                    { label: 'COGS of This Month', value: fmt(cogs), note: 'Goods + shipping + fees: 38% of orders', color: '#7C3AED', info: true },
                  ].map(kpi => (
                    <div key={kpi.label} className="relative rounded-xl border border-slate-200 p-2.5">
                      <div className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">
                        {kpi.label}
                        {kpi.info && <Info className="h-3 w-3 text-slate-400" />}
                        {kpi.info && (
                          <span className="group/info absolute right-2 top-2 z-10">
                            <span className="pointer-events-none hidden w-40 rounded bg-slate-900 p-1.5 text-[9px] font-normal leading-snug text-white group-hover/info:block">COGS combines supplier goods cost, outbound shipping and marketplace fees on every order this month.</span>
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-lg font-extrabold text-slate-900">{kpi.value}</div>
                      <div className="mt-0.5 text-[9px] text-slate-500">{kpi.note}</div>
                      <div className="mt-1.5 h-1 rounded-full" style={{ background: kpi.color }} />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Delivered', value: String(delivered), note: 'Tracking verified', color: '#059669' },
                  { label: 'In Transit', value: String(inTransit), note: 'Live carrier scan', color: '#2563EB' },
                  { label: 'Awaiting Dispatch', value: String(awaiting), note: 'Supplier processing', color: '#D97706' },
                  { label: 'Delivery Success', value: `${deliveryRate}%`, note: 'Delivered / all orders', color: '#7C3AED' },
                ].map(item => (
                  <div key={item.label} className="rounded-xl border border-slate-200 p-3">
                    <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">{item.label}</div>
                    <div className="mt-1 text-xl font-extrabold text-slate-900">{item.value}</div>
                    <div className="text-[9.5px] text-slate-500">{item.note}</div>
                    <div className="mt-2 h-1 rounded-full" style={{ background: item.color }} />
                  </div>
                ))}
                <div className="sm:col-span-2 lg:col-span-4">
                  <div className="flex flex-wrap gap-2">
                    {orders.length === 0 && <span className="text-[11px] text-slate-500">No orders yet — delivery statistics update the moment your first order syncs.</span>}
                    <button onClick={() => go('orders')} className="sd-btn sd-btn-ghost ml-auto !py-1.5 !text-[10.5px]">Open order pipeline <ArrowRight className="h-3 w-3" /></button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Operation strategy */}
          <div className="sd-card p-3.5">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(Object.keys(STRATEGY) as (keyof typeof STRATEGY)[]).map(item => (
                <button key={item} onClick={() => setStrategyTab(item)} className={`rounded-lg px-3 py-1.5 text-[11px] font-bold ${strategyTab === item ? 'text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`} style={strategyTab === item ? { background: 'var(--sd-s)' } : undefined}>
                  {item}
                </button>
              ))}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {STRATEGY[strategyTab].map(card => (
                <button
                  key={card.title}
                  onClick={() => openInfo(card.title, [card.desc, strategyTab === 'Videos' ? 'Open the lesson to mark progress — each tutorial includes a step-by-step checklist.' : 'Saved to your operations library so you can revisit it any time.', `${card.tag}`])}
                  className="group rounded-xl border border-slate-200 p-3 text-left hover:border-[color:var(--sd-s)] hover:bg-slate-50"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg text-white" style={{ background: 'var(--sd-p)' }}>
                      {strategyTab === 'Videos' ? <Play className="h-3.5 w-3.5" /> : strategyTab === 'Our Services' ? <Truck className="h-3.5 w-3.5" /> : <GraduationCap className="h-3.5 w-3.5" />}
                    </span>
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[8.5px] font-bold text-slate-500">{card.tag}</span>
                  </div>
                  <div className="mt-2 text-[11.5px] font-bold leading-snug text-slate-900">{card.title}</div>
                  <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-500">{card.desc}</div>
                  <div className="mt-2 flex items-center gap-1 text-[9.5px] font-bold text-[color:var(--sd-s)]">Open <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" /></div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right rail */}
        <div className="min-w-0 space-y-4">
          <AccountRail user={user} go={go} openInfo={openInfo} />
          <div className="sd-card overflow-hidden">
            <div className="flex items-center justify-between px-3.5 pt-3">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500">Your Sourcing Agent</h3>
              <span className="flex gap-1">
                {AGENTS.map((item, index) => (
                  <button key={item.name} onClick={() => setAgent(index)} aria-label={`Show ${item.name}`} className={`h-1.5 rounded-full transition-all ${agent === index ? 'w-4' : 'w-1.5 bg-slate-300'}`} style={{ background: agent === index ? 'var(--sd-s)' : undefined }} />
                ))}
              </span>
            </div>
            <div className="p-3">
              <div className="sd-hero rounded-xl p-3 text-white">
                <div className="flex items-center gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 text-xs font-bold ring-1 ring-white/30">{AGENTS[agent].name.split(' ').map(part => part[0]).join('')}</span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold">{AGENTS[agent].name}</div>
                    <div className="text-[9.5px] text-white/70">{AGENTS[agent].title}</div>
                    <div className="text-[9px] text-white/55">{AGENTS[agent].region}</div>
                  </div>
                  <span className="ml-auto rounded-full bg-white/15 px-1.5 py-0.5 text-[9px] font-bold">{AGENTS[agent].price}</span>
                </div>
                <p className="mt-2 text-[10px] leading-snug text-white/80">{AGENTS[agent].bio}</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {AGENTS[agent].skills.map(skill => <span key={skill} className="rounded-full bg-white/15 px-1.5 py-0.5 text-[8.5px] font-semibold">{skill}</span>)}
                </div>
              </div>
              <div className="mt-2 flex gap-1.5">
                <button onClick={() => setAgent((agent + AGENTS.length - 1) % AGENTS.length)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Previous agent"><ChevronLeft className="h-3.5 w-3.5" /></button>
                <button onClick={() => setAgent((agent + 1) % AGENTS.length)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Next agent"><ChevronRight className="h-3.5 w-3.5" /></button>
                <button onClick={() => go('agents')} className="sd-btn sd-btn-primary flex-1 !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}>Find an Agent Now</button>
              </div>
            </div>
          </div>

          <div className="sd-card p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-slate-500">Recommended Hot Ads</h3>
              <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-[8.5px] font-bold text-rose-600">Viral</span>
            </div>
            <div className="space-y-1.5">
              {hot.length === 0 && picksLoading && Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex animate-pulse items-center gap-2 p-1">
                  <div className="h-9 w-9 shrink-0 rounded-lg bg-slate-100" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-2.5 w-full rounded bg-slate-100" />
                    <div className="h-2 w-1/2 rounded bg-slate-100" />
                  </div>
                </div>
              ))}
              {hot.length === 0 && !picksLoading && (
                <p className="px-1 py-2 text-[10px] leading-snug text-slate-500">No live hot pick came back just now. The trending feed below reads AliExpress and Alibaba directly — press Refresh live feed there.</p>
              )}
              {hot.map(product => (
                <a
                  key={product.id}
                  href={product.url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center gap-2 rounded-lg p-1 text-left hover:bg-slate-50"
                  title={product.url ? `Open this product on ${product.supplier}` : product.title}
                >
                  <img src={product.image} alt={product.title} className="h-9 w-9 shrink-0 rounded-lg object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[10.5px] font-semibold text-slate-800">{product.title}</span>
                    <span className="block text-[9px] text-slate-500">
                      {product.supplier}{product.rating > 0 ? ` · ${product.rating}★` : ' · live listing'}{product.orders > 0 ? ` · ${product.orders.toLocaleString('en-US')} sold` : ''}
                    </span>
                  </span>
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      <TrendingGrid />
    </div>
  )
}

function AccountRail({ user, go, openInfo }: {
  user: { name: string; id: string; email: string } | null
  go: (view: string) => void
  openInfo: (title: string, body: string[]) => void
}) {
  const [copied, setCopied] = useState(false)
  const name = user?.name ?? 'Guest Seller'
  const id = user?.id ?? 'SD-GUEST-0001'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard blocked */ }
  }

  return (
    <div className="sd-card p-3.5">
      <div className="flex items-center gap-2.5">
        <span className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-extrabold text-white" style={{ background: 'var(--sd-s)' }}>
          {name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0">
          <div className="truncate text-sm font-bold text-slate-900">{name}</div>
          <button onClick={copy} className="flex items-center gap-1 text-[9.5px] text-slate-500 hover:text-slate-800" title="Copy account ID">
            {id.slice(0, 16)} {copied ? '✓' : <Copy className="h-2.5 w-2.5" />}
          </button>
        </div>
        <span className="ml-auto rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">LV1</span>
      </div>

      <div className="mt-3">
        <div className="flex justify-between text-[9px] font-semibold text-slate-500"><span>LV1</span><span>VIP</span></div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: '18%', background: 'var(--sd-a)' }} /></div>
        <div className="mt-1 text-[9px] text-slate-500">Spend $500 to reach LV2</div>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1">
        {[
          { label: 'Wallet', value: '$0', icon: Wallet, target: 'wallet' },
          { label: 'Points', value: '0', icon: Coins, target: 'prime' },
          { label: 'Skills', value: '0', icon: GraduationCap, target: 'activity' },
          { label: 'AI Credits', value: '20', icon: Brain, target: 'ticket' },
        ].map(stat => {
          const Icon = stat.icon
          return (
            <button key={stat.label} onClick={() => go(stat.target)} className="rounded-lg border border-slate-200 px-1 py-1.5 text-center hover:border-[color:var(--sd-s)] hover:bg-slate-50">
              <Icon className="mx-auto h-3.5 w-3.5 text-[color:var(--sd-s)]" />
              <div className="mt-0.5 text-[10.5px] font-extrabold leading-none text-slate-900">{stat.value}</div>
              <div className="text-[8px] leading-tight text-slate-500">{stat.label}</div>
            </button>
          )
        })}
      </div>

      <button
        onClick={() => openInfo('Coupons and Cards', ['You have 1 welcome coupon available on your first order.', 'Add a payment card in Settings → Auto-payment Management to unlock one-click checkout.', 'Coupons stack with Prime member pricing on sourcing fees.'])}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 text-[10.5px] font-bold text-slate-700 hover:border-[color:var(--sd-s)] hover:bg-slate-50"
      >
        Coupons and Cards <ChevronRight className="h-3 w-3" />
      </button>

      <div className="mt-2 flex items-center gap-1 text-[9px] text-emerald-600"><ShieldCheck className="h-3 w-3" /> Account protected · zero risk</div>
      <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-[9px] text-slate-500">
        <span className="flex items-center gap-1"><DollarSign className="h-3 w-3" /> Sale $0.00</span>
        <button onClick={() => go('prime')} className="font-bold text-[color:var(--sd-s)]">Go Prime <Sparkles className="inline h-2.5 w-2.5" /></button>
      </div>
    </div>
  )
}

