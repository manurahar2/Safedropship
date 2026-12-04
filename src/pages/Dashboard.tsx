import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Shield, ShieldCheck, LayoutDashboard, Search, ShoppingCart, Factory,
  Warehouse, Bell, ChevronDown, Zap, CheckCircle2, AlertTriangle,
  TrendingUp, Lock, Store, ArrowRight, X, RefreshCw, Plus,
  Sparkles, Users, Menu, DollarSign, Activity, Layers, Package, Truck,
  ChevronRight, PanelLeftClose, PanelLeftOpen, MessageSquare, Handshake,
  GraduationCap, Rocket, Plug, Tag, Settings as Cog, Crown, Download, Flame, Star, PackageCheck, type LucideIcon
} from 'lucide-react'
import {
  safetyMeta, demandLevel, type SafetyBadge
} from '../data/products'
import {
  apiService, applyRule, ruleLabel,
  type Order, type PricingRule, type Role
} from '../data/apiService'
import { useStore } from '../data/useStore'
import SupplierWorkspace from './SupplierWorkspace'
import PrepWorkspace from './PrepWorkspace'
import AnalyticsSuite from './AnalyticsSuite'
import AdminPanel from './AdminPanel'
import ComplianceDrawer, { LockChip } from '../components/ComplianceDrawer'
import OfferRibbon from '../components/OfferRibbon'
import CatalogGrid from '../components/CatalogGrid'
import { showcaseProducts } from '../data/marketplace'
import { productPhoto, allowsSinglePiece, isBulkSupplier } from '../data/productMedia'
import MOQFilter, { type MoqMode } from '../components/MOQFilter'
import BlindRepackToggle from '../components/BlindRepackToggle'
import PaymentGatewayConfig from '../components/PaymentGatewayConfig'
import ConnectedAppsPanel from '../components/ConnectedAppsPanel'
import RepackRoutingPanel from '../components/RepackRoutingPanel'
import { useDashboardMetrics, type DashboardState } from '../data/dashboardMetrics'
import ReviewsSection from '../components/ReviewsSection'
import SettingsPage from './SettingsPage'
import SuppliersPage from './SuppliersPage'
import ExtensionPage from './ExtensionPage'
import SupplierSearch from '../components/SupplierSearch'
import ImportByUrl from '../components/ImportByUrl'
import UltraPremiumHero from '../components/UltraPremiumHero'
import { usePlan } from '../data/planContext'
import { connectAmazonStore } from '../data/appsService'
import TopSearchBar from '../components/TopSearchBar'
import { useInstalledApps } from '../data/installedApps'
import DisputeCenter, { type DisputeTicket } from '../components/DisputeCenter'
import { fetchDisputeTickets, insertDisputeTicket } from '../data/cloudSync'
import { signOutUser } from '../data/authService'
import { RoutePill, ShipFromToBar } from '../components/ShippingProvider'
import {
  AppsView, BrandsView, CartView, CommunityView, FactoriesView,
  MyProductsView, ServicesView, StoresView,
} from './MarketplaceViews'

type FbaShipment = {
  id: string
  factory: string
  warehouse: string
  units: number
  fnsku: string
  status: string
}

const roles: { id: Role; label: string; desc: string }[] = [
  { id: 'seller', label: 'Seller Workspace', desc: 'Dropshipping & multi-channel seller' },
  { id: 'supplier', label: 'Supplier & Factory Portal', desc: 'B2B wholesale & factory catalog' },
  { id: 'prep', label: 'Prep Warehouse 3PL', desc: 'Blind repackaging & FBA prep' },
]

type NavEntry = { id: string; label: string; icon: LucideIcon; badge?: number }

/** Sidebar entries that open a dedicated route instead of an in-page section. */
const NAV_ROUTES: Record<string, string> = {
  'command': '/dashboard',
  'settings': '/settings',
  'high-demanding': '/high-demanding',
  'top-trending': '/top-trending',
  'top-rated': '/top-rated',
  'owner-console': '/admin',
  'apps-marketplace': '/apps',
  'my-installed-apps': '/my-installed-apps',
}

/** The primary left-hand navigation, in the order a seller works through the app. */
const primaryNav: NavEntry[] = [
  { id: 'command', label: 'Home', icon: LayoutDashboard },
  { id: 'importer', label: 'Products', icon: Search },
  { id: 'high-demanding', label: 'High Demanding Products', icon: Flame },
  { id: 'top-trending', label: 'Top Trending', icon: TrendingUp },
  { id: 'top-rated', label: 'Top Rated', icon: Star },
  { id: 'apps-marketplace', label: 'Apps & Suppliers', icon: Store },
  { id: 'my-installed-apps', label: 'My Installed Apps', icon: PackageCheck },
  { id: 'settings', label: 'Settings', icon: Cog },
]

const sellerGroups: { id: string; label: string; items: NavEntry[] }[] = [
  {
    id: 'sourcing', label: 'Sourcing', items: [
      { id: 'factories', label: 'Factories', icon: Factory },
      { id: 'brands', label: 'Brands', icon: Tag },
      { id: 'mapping', label: 'Sourcing', icon: Layers },
      { id: 'stores', label: 'Stores', icon: Store },
      { id: 'suppliers', label: 'Suppliers', icon: Handshake },
    ],
  },
  {
    id: 'community', label: 'Community', items: [
      { id: 'community', label: 'Community', icon: MessageSquare },
      { id: 'agents', label: 'Agents', icon: Handshake },
      { id: 'mentors', label: 'Mentors', icon: GraduationCap },
      { id: 'elites', label: 'Elites', icon: Rocket },
    ],
  },
  {
    id: 'workspace', label: 'Workspace', items: [
      { id: 'myproducts', label: 'My Products', icon: Package },
      { id: 'cart', label: 'Cart', icon: ShoppingCart },
      { id: 'orders', label: 'Orders', icon: Truck },
      { id: 'services', label: 'Services', icon: Warehouse },
      { id: 'apps', label: 'Apps', icon: Plug },
      { id: 'extension', label: 'Download Extension', icon: Download },
      { id: 'myhub', label: 'My SafeDropship', icon: Shield },
      { id: 'admin', label: 'Admin Panel', icon: Shield },
      { id: 'owner-console', label: 'Owner Console', icon: Crown },
    ],
  },
]

function NavButton({ item, active, rail, onSelect }: { item: NavEntry; active: string; rail: boolean; onSelect: (id: string) => void }) {
  const Icon = item.icon
  const isActive = active === item.id
  return (
    <button
      onClick={() => onSelect(item.id)}
      title={item.label}
      className={`w-full flex items-center ${rail ? 'justify-center' : 'gap-3'} px-2.5 py-2 rounded-lg text-sm font-medium transition border
        ${isActive ? 'bg-maroon-700/20 text-maroon-500 border-maroon-600/40' : 'text-slate-300 hover:bg-white/5 hover:text-white border-transparent'}`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      {!rail && <span className="flex-1 text-left truncate">{item.label}</span>}
      {!rail && item.badge ? (
        <span className="ml-auto shrink-0 rounded-full bg-maroon-700 px-1.5 py-0.5 text-[9px] font-bold text-white">
          {item.badge}
        </span>
      ) : null}
    </button>
  )
}

const supplierNav = [
  { id: 'sup-overview', label: 'Factory Overview', icon: Factory },
  { id: 'sup-listings', label: 'Wholesale Listings', icon: Package },
  { id: 'sup-new', label: 'List New Product', icon: Plus },
  { id: 'sup-verify', label: '5-Point Verification', icon: ShieldCheck },
  { id: 'sup-orders', label: 'Dropship & RFQ Orders', icon: ShoppingCart },
]

const prepNav = [
  { id: 'prep-scan', label: 'Inbound Scan Station', icon: Search },
  { id: 'prep-repack', label: 'Repack & Invoice Removal', icon: Package },
  { id: 'prep-outbound', label: 'Blind Labels & Dispatch', icon: Truck },
]

const startingSection = (nextRole: Role) =>
  nextRole === 'supplier' ? 'sup-overview' : nextRole === 'prep' ? 'prep-scan' : 'command'

const stageNames = ['Awaiting Supplier Confirmation', 'At Prep Warehouse (Re-Packaging)', 'Valid Tracking Verified', 'Delivered']

const badgeIcon: Record<SafetyBadge, typeof ShieldCheck> = {
  safe: ShieldCheck,
  prep: Warehouse,
  risk: AlertTriangle,
}

export default function Dashboard() {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { auth } = useStore()
  const dashboard = useDashboardMetrics()
  const [role, setRole] = useState<Role>(() => {
    const requested = searchParams.get('role')
    if (requested === 'seller' || requested === 'supplier' || requested === 'prep') return requested
    return auth?.role ?? 'seller'
  })
  const [roleOpen, setRoleOpen] = useState(false)
  const [active, setActive] = useState(() => {
    const section = searchParams.get('section')
    if (section) return section
    if (location.pathname === '/settings') return 'settings'
    return startingSection(role)
  })
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [rail, setRail] = useState(false)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ winning: true, apps: true, sourcing: true, community: true, workspace: true })
  const installedApps = useInstalledApps()
  const [toast, setToast] = useState(() => {
    const amazon = searchParams.get('amazon')
    const messages: Record<string, string> = {
      connected: 'Amazon connected — orders and FBA shipments start syncing.',
      declined: 'Amazon connection cancelled — nothing was changed.',
      unavailable: 'Amazon connection is not switched on for this deployment yet.',
      'storage-unavailable': 'Amazon approved, but this deployment cannot store the connection yet.',
      'exchange-failed': 'Amazon rejected the authorization. Try again from Suppliers.',
      'save-failed': 'Amazon authorized but the store could not be saved. Try again.',
      incomplete: 'Amazon did not return an authorization code. Try again.',
    }
    if (amazon) return messages[amazon] ?? 'Amazon connection did not finish.'
    if (searchParams.get('welcome')) return 'Your workspace is ready — start with a product search.'
    return ''
  })
  const navItems = role === 'supplier' ? supplierNav : prepNav
  const select = (id: string) => {
    const route = NAV_ROUTES[id]
    setSidebarOpen(false)
    if (route) { setActive(id); navigate(route); return }
    setActive(id)
    // Keep the URL honest so a refresh re-opens the same section.
    if (location.pathname !== '/dashboard') navigate(`/dashboard?section=${encodeURIComponent(id)}`)
  }
  const initials = auth
    ? auth.name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()
    : 'SD'

  const notify = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2600)
  }

  // Landing here straight from Amazon's consent screen or from checkout.
  useEffect(() => {
    if (!searchParams.get('amazon') && !searchParams.get('welcome')) return
    navigate('/dashboard', { replace: true })
  }, [searchParams, navigate])

  // The /settings route and /dashboard?section=… both drive the visible section.
  useEffect(() => {
    const next = location.pathname === '/settings'
      ? 'settings'
      : location.pathname === '/dashboard'
        ? new URLSearchParams(location.search).get('section') ?? 'command'
        : null
    if (!next) return
    const timer = window.setTimeout(() => setActive(next), 0)
    return () => window.clearTimeout(timer)
  }, [location.pathname, location.search])

  return (
    <div className="h-screen flex flex-col bg-navy-900 text-white overflow-hidden">
      <OfferRibbon />
      {/* Header */}
      <header className="h-16 shrink-0 flex items-center justify-between px-4 lg:px-5 border-b border-glassborder bg-navy-900/95 backdrop-blur z-40">
        <div className="flex items-center gap-3">
          <button className="lg:hidden p-2 rounded hover:bg-white/10" onClick={() => setSidebarOpen(!sidebarOpen)}>
            <Menu className="w-5 h-5" />
          </button>
          <button onClick={() => navigate('/dashboard')} className="flex items-center gap-2" aria-label="SafeDropship dashboard" title="Go to dashboard">
            <div className="w-8 h-8 rounded-lg maroon-btn flex items-center justify-center">
              <Shield className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-lg hidden sm:block">SafeDropship</span>
            <span className="hidden xl:inline-flex items-center gap-1 px-2 py-1 rounded-full border border-amber-400/40 bg-amber-400/10 text-[9px] font-bold uppercase tracking-[0.18em] text-amber-300">
              <Crown className="w-3 h-3" /> Ultra Premium
            </span>
          </button>

          {/* Role switcher */}
          <div className="relative">
            <button onClick={() => setRoleOpen(!roleOpen)} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-800 border border-glassborder text-xs sm:text-sm hover:border-maroon-600/60 transition">
              <Users className="w-4 h-4 text-maroon-500" />
              <span className="hidden md:block">{roles.find(r => r.id === role)?.label}</span>
              <span className="md:hidden">{role === 'seller' ? 'Seller' : role === 'supplier' ? 'Supplier' : 'Prep 3PL'}</span>
              <ChevronDown className="w-4 h-4 text-slate-400" />
            </button>
            {roleOpen && (
              <div className="absolute top-full mt-2 left-0 w-72 bg-navy-800 border border-glassborder rounded-xl shadow-2xl py-1 z-50">
                {roles.map(r => (
                  <button key={r.id} onClick={() => { setRole(r.id); setRoleOpen(false); setActive(startingSection(r.id)); notify(`Switched to ${r.label}`) }}
                    className={`w-full text-left px-4 py-3 hover:bg-maroon-700/20 transition ${role === r.id ? 'bg-maroon-700/15' : ''}`}>
                    <div className={`text-sm font-semibold ${role === r.id ? 'text-maroon-500' : 'text-slate-100'}`}>{r.label}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{r.desc}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <RoutePill />
          <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" /> SafeDropship Shield: 100% Policy Safe
          </div>
          <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slateblue-600/15 border border-slateblue-500/30 text-slate-200 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> 24/7 Cloud Sync
          </div>
          <button
            onClick={() => navigate('/settings')}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-slate-300 hover:bg-white/5 hover:text-white transition"
            title="Settings"
            aria-label="Settings"
          >
            <Cog className="w-5 h-5" />
            <span className="hidden lg:block text-xs font-semibold">Settings</span>
          </button>
          <button className="relative p-2 rounded-lg hover:bg-white/5 transition" onClick={() => notify('Shield gatekeeper active — all clear')}>
            <Bell className="w-5 h-5 text-slate-300" />
            <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-maroon-500" />
          </button>
          {auth ? (
            <div className="flex items-center gap-2">
              <div className="hidden sm:block text-right leading-tight">
                <div className="text-[11px] font-semibold max-w-[150px] truncate">{auth.name}</div>
                <div className="text-[10px] text-slate-400">{auth.role === 'prep' ? '3PL Partner' : auth.role === 'supplier' ? 'Verified Supplier' : 'Seller'}</div>
              </div>
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-maroon-600 to-slateblue-600 flex items-center justify-center text-xs font-bold">{initials}</div>
              <button onClick={() => { apiService.auth.signOut(); void signOutUser(); navigate('/') }} className="text-[11px] text-slate-400 hover:text-white px-1" title={auth.email}>Sign out</button>
            </div>
          ) : (
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-maroon-600 to-slateblue-600 flex items-center justify-center text-sm font-bold">SD</div>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside
          style={{ width: rail ? 80 : 256, minWidth: rail ? 80 : 256 }}
          className={`${sidebarOpen ? 'fixed inset-y-0 left-0 top-16 z-30' : 'hidden'} lg:flex shrink-0 max-w-[256px] bg-navy-950 border-r border-glassborder flex-col overflow-hidden`}
        >
          <div className="px-2.5 pt-3 pb-1">
            <button
              onClick={() => navigate('/dashboard')}
              title="SafeDropship — go to dashboard"
              aria-label="SafeDropship dashboard"
              className={`flex items-center gap-2 w-full rounded-lg py-1 hover:bg-white/5 transition ${rail ? 'justify-center' : 'px-1'}`}
            >
              <div className="w-8 h-8 rounded-lg maroon-btn flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-white" />
              </div>
              {!rail && <span className="font-bold text-sm text-white">SafeDropship</span>}
            </button>
          </div>

          <div className="px-2.5 pt-2 pb-2 flex items-center gap-2">
            {!rail && (
              <div className="min-w-0 px-1">
                <div className="text-[10px] uppercase tracking-widest text-slate-500">Workspace</div>
                <div className="text-sm font-semibold text-slate-200 mt-1 truncate">{roles.find(r => r.id === role)?.label}</div>
              </div>
            )}
            <button
              onClick={() => setRail(!rail)}
              aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition ${rail ? 'mx-auto' : 'ml-auto'}`}
            >
              {rail ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <nav className="flex-1 py-2 px-2 space-y-1 overflow-y-auto">
            {role === 'seller' ? (
              <>
                {primaryNav.map(item => (
                  <NavButton
                    key={item.id}
                    item={item.id === 'my-installed-apps' ? { ...item, badge: installedApps.count } : item}
                    active={active}
                    rail={rail}
                    onSelect={select}
                  />
                ))}
                {sellerGroups.map(group => {
                  const open = openGroups[group.id] ?? true
                  const groupActive = group.items.some(item => item.id === active)
                  return (
                    <div key={group.id} className="pt-1.5">
                      {rail
                        ? <div className="mx-2 my-1.5 border-t border-glassborder" />
                        : (
                          <button
                            onClick={() => setOpenGroups(prev => ({ ...prev, [group.id]: !open }))}
                            className={`w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[10px] uppercase tracking-[0.16em] font-bold transition ${groupActive ? 'text-maroon-500' : 'text-slate-500 hover:text-slate-300'}`}
                          >
                            <ChevronRight className={`w-3 h-3 transition ${open ? 'rotate-90' : ''}`} /> {group.label}
                          </button>
                        )}
                      {(open || rail) && group.items.map(item => (
                        <NavButton key={item.id} item={item} active={active} rail={rail} onSelect={select} />
                      ))}
                    </div>
                  )
                })}
              </>
            ) : (
              navItems.map(item => <NavButton key={item.id} item={item} active={active} rail={rail} onSelect={select} />)
            )}
          </nav>

          {!rail && (
            <div className="p-3 border-t border-glassborder">
              <div className="glass-card rounded-lg p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Valid Tracking</span>
                  <span className="text-emerald-400 font-bold">{dashboard.loading ? '—' : `${Math.round(dashboard.metrics.trackingRatePct * 10) / 10}%`}</span>
                </div>
                <div className="h-1.5 rounded-full bg-navy-800 mt-2 overflow-hidden">
                  <div className="h-full bg-emerald-400" style={{ width: `${dashboard.metrics.trackingRatePct}%` }} />
                </div>
                <div className="text-[10px] text-slate-500 mt-1.5">
                  {dashboard.signedIn
                    ? `${dashboard.metrics.verifiedOrders}/${dashboard.metrics.ordersTracked} orders · ${dashboard.metrics.connectedStores} store${dashboard.metrics.connectedStores === 1 ? '' : 's'}`
                    : 'Sign in to sync live data'}
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Main */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          {role === 'seller' && (
            <div className="mb-5">
              <TopSearchBar />
            </div>
          )}
          {role === 'supplier' ? (
            <SupplierWorkspace section={active} notify={notify} />
          ) : role === 'prep' ? (
            <PrepWorkspace section={active} notify={notify} />
          ) : (
            <>
              {active === 'command' && <CommandCenter role={role} notify={notify} dashboard={dashboard} name={auth?.name ?? ''} onNavigate={select} />}
              {active === 'analytics' && <AnalyticsSuite notify={notify} />}
              {active === 'importer' && <Importer notify={notify} />}
              {active === 'factories' && <FactoriesView notify={notify} />}
              {active === 'brands' && <BrandsView notify={notify} />}
              {active === 'mapping' && <MappingEngine notify={notify} />}
              {active === 'stores' && <StoresView notify={notify} />}
              {active === 'suppliers' && <SuppliersPage notify={notify} />}
              {active === 'extension' && <ExtensionPage notify={notify} onImported={id => navigate(`/dashboard/product/${id}`)} />}
              {(active === 'community' || active === 'agents' || active === 'mentors' || active === 'elites') && (
                <CommunityView kind={active as 'community' | 'agents' | 'mentors' | 'elites'} notify={notify} />
              )}
              {active === 'myproducts' && <MyProductsView notify={notify} />}
              {active === 'cart' && <CartView notify={notify} />}
              {active === 'orders' && <OrdersPipeline notify={notify} />}
              {active === 'apps' && <AppsView notify={notify} />}
              {active === 'settings' && <SettingsPage notify={notify} onOpenApps={() => setActive('apps')} />}
              {active === 'myhub' && <MySafeDropship notify={notify} />}
              {active === 'admin' && <AdminPanel notify={notify} />}
              {active === 'services' && (
                <div className="space-y-7"><ServicesView notify={notify} /><FbaCenter notify={notify} /></div>
              )}
              {active === 'b2b' && <RfqHub notify={notify} />}
              {active === 'fba' && <FbaCenter notify={notify} />}
              {active === 'safety' && <SafetyCenter notify={notify} />}
            </>
          )}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 px-4 py-3 rounded-xl bg-navy-800 border border-emerald-500/40 shadow-2xl text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}
    </div>
  )
}

function SectionHead({ title, sub, right }: { title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-slate-400 mt-1">{sub}</p>
      </div>
      {right}
    </div>
  )
}

function Stat({ label, value, note, tone }: { label: string; value: string; note: string; tone: string }) {
  return (
    <div className="glass-card rounded-xl p-5">
      <div className="text-[11px] uppercase tracking-wide text-slate-400">{label}</div>
      <div className="text-2xl font-extrabold mt-2">{value}</div>
      <div className={`text-xs mt-1.5 ${tone}`}>{note}</div>
    </div>
  )
}

/* 1. Command Center */
function CommandCenter({ role, notify, dashboard, name, onNavigate }: { role: Role; notify: (m: string) => void; dashboard: DashboardState; name: string; onNavigate: (id: string) => void }) {
  const { metrics, loading, signedIn, syncedAt } = dashboard
  const roleLabel = roles.find(r => r.id === role)?.label
  const storeSummary = metrics.storeNames.join(' · ')
  const lastSynced = syncedAt ? new Date(syncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null
  const money = (value: number) => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const pct = (value: number) => `${Math.round(value * 10) / 10}%`
  const maxStage = Math.max(1, ...metrics.stageCounts)

  const feed: { icon: LucideIcon; tone: string; title: string; desc: string }[] = []
  if (metrics.connectedStores > 0) {
    feed.push({
      icon: Plug, tone: 'text-emerald-400',
      title: `${metrics.connectedStores} store${metrics.connectedStores === 1 ? '' : 's'} connected`,
      desc: storeSummary,
    })
  }
  metrics.recentOrders.forEach(order => {
    feed.push({
      icon: Package, tone: 'text-slateblue-500',
      title: `${order.id} · ${stageNames[order.stage]}`,
      desc: `${order.store} · ${order.customer} · ${money(order.total)}`,
    })
  })
  if (metrics.ordersTracked > 0 && metrics.awaitingTracking > 0) {
    feed.push({
      icon: AlertTriangle, tone: 'text-amber-400',
      title: `${metrics.awaitingTracking} order${metrics.awaitingTracking === 1 ? '' : 's'} awaiting a live carrier scan`,
      desc: 'Marketplace tracking sync stays blocked until the first checkpoint lands.',
    })
  } else if (metrics.ordersTracked > 0) {
    feed.push({
      icon: TrendingUp, tone: 'text-emerald-400',
      title: 'Valid-tracking gatekeeper clear',
      desc: 'Every order on your connected stores has a verified carrier scan.',
    })
  }
  if (metrics.lowStockListings > 0) {
    feed.push({
      icon: AlertTriangle, tone: 'text-amber-400',
      title: `${metrics.lowStockListings} listing${metrics.lowStockListings === 1 ? '' : 's'} below the stock buffer`,
      desc: 'Supplier stock is under 5 units — the zero-cancellation buffer paused it.',
    })
  }
  const feedItems = feed.slice(0, 5)

  return (
    <div className="space-y-5">
      <UltraPremiumHero variant="dashboard" name={name} onNavigate={onNavigate} />
      <SectionHead title="Command Center" sub={`${roleLabel} · live counts for your account`}
        right={
          <div className="px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wide border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
            {loading ? 'Loading live data…' : signedIn ? `Firestore sync${lastSynced ? ` · ${lastSynced}` : ''}` : 'Sign in to sync'}
          </div>
        } />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat label="Total Connected Stores" value={loading ? '—' : String(metrics.connectedStores)} note={!signedIn ? 'Sign in to sync your store connections' : storeSummary || 'No store connected yet'} tone="text-emerald-400" />
        <Stat label="Active Autopilot Orders" value={loading ? '—' : String(metrics.activeOrders)} note={!signedIn ? 'Sign in to load live counts' : metrics.ordersTracked === 0 ? 'No orders on your connected stores yet' : `${metrics.verifiedOrders} verified · ${metrics.awaitingTracking} awaiting scan`} tone="text-emerald-400" />
        <Stat label="Net Profit Margin" value={loading ? '—' : metrics.marginPct === null ? '—' : pct(metrics.marginPct)} note={!signedIn ? 'Sign in to load live counts' : metrics.marginPct === null ? 'No sales recorded yet' : `${money(metrics.revenue)} revenue · ${money(metrics.cost)} supplier cost${metrics.pricedOrders < metrics.ordersTracked ? ` · ${metrics.ordersTracked - metrics.pricedOrders} order(s) unpriced` : ''}`} tone="text-slateblue-500" />
        <Stat label="Valid Tracking Rate" value={loading ? '—' : pct(metrics.trackingRatePct)} note={!signedIn ? 'Sign in to load live counts' : metrics.ordersTracked === 0 ? 'No orders to verify yet' : `${metrics.verifiedOrders}/${metrics.ordersTracked} orders verified by carrier scan`} tone="text-emerald-400" />
      </div>

      <ConnectedAppsPanel />

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 glass-card rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="font-semibold flex items-center gap-2"><Activity className="w-4 h-4 text-maroon-500" /> Live Order Pipeline</div>
            <span className="text-xs text-slate-400">{metrics.ordersTracked} order(s) on connected stores</span>
          </div>
          {metrics.ordersTracked === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center gap-2 text-center text-xs text-slate-500">
              <Truck className="w-6 h-6 text-slate-600" />
              {signedIn ? 'No orders yet on your connected stores.' : 'Sign in to load your live order pipeline.'}
            </div>
          ) : (
            <>
              <div className="flex items-end gap-2 h-44">
                {metrics.stageCounts.map((count, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center justify-end gap-1.5">
                    <span className="text-[10px] font-bold text-slate-300">{count}</span>
                    <div className="w-full rounded-t-md bg-gradient-to-t from-maroon-700 to-maroon-500" style={{ height: `${count === 0 ? 4 : Math.max(12, Math.round((count / maxStage) * 120))}px` }} />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-2 text-[9px] text-slate-500 mt-2 text-center">
                <span>Awaiting supplier</span><span>At prep</span><span>Verified</span><span>Delivered</span>
              </div>
            </>
          )}
        </div>

        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold mb-4 flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400" /> Shield Activity Feed</div>
          <div className="space-y-3">
            {feedItems.length === 0 && (
              <div className="flex gap-3">
                <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-slate-500" />
                <div>
                  <div className="text-xs font-semibold">No activity yet</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Connect a store in Apps &amp; Integrations and live order events will appear here.</div>
                </div>
              </div>
            )}
            {feedItems.map((a, i) => {
              const Icon = a.icon
              return (
                <div key={`${a.title}-${i}`} className="flex gap-3">
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${a.tone}`} />
                  <div>
                    <div className="text-xs font-semibold">{a.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{a.desc}</div>
                  </div>
                </div>
              )
            })}
          </div>
          <button onClick={() => notify('Gatekeeper log exported')} className="mt-4 w-full py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5 transition">Export Safety Log</button>
        </div>
      </div>

      <ReviewsSection embedded />

      <div className="grid md:grid-cols-3 gap-4">
        {[
          { t: '24/7 Cloud Sync', d: metrics.connectedStores > 0 ? `${metrics.connectedStores} store${metrics.connectedStores === 1 ? '' : 's'} synced${lastSynced ? ` at ${lastSynced}` : ' from Firestore'}` : 'No store connected yet', icon: RefreshCw, c: 'text-emerald-400' },
          { t: 'Valid-Tracking Gatekeeper', d: `${metrics.awaitingTracking} tracking number${metrics.awaitingTracking === 1 ? '' : 's'} awaiting live carrier scan`, icon: ShieldCheck, c: 'text-slateblue-500' },
          { t: 'Stock Buffer', d: `${metrics.lowStockListings} listing${metrics.lowStockListings === 1 ? '' : 's'} paused · supplier stock below 5 units`, icon: AlertTriangle, c: 'text-amber-400' },
        ].map(x => {
          const Icon = x.icon
          return (
            <div key={x.t} className="glass-card rounded-xl p-4 flex items-start gap-3">
              <Icon className={`w-5 h-5 mt-0.5 ${x.c}`} />
              <div>
                <div className="text-sm font-semibold">{x.t}</div>
                <div className="text-xs text-slate-400 mt-0.5">{x.d}</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* My SafeDropship · revenue analytics + safety shield */
function MySafeDropship({ notify }: { notify: (m: string) => void }) {
  const [tab, setTab] = useState<'analytics' | 'safety'>('analytics')
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {([
          { id: 'analytics', label: 'Revenue & Profit Analytics' },
          { id: 'safety', label: 'Safety Shield & Settings' },
        ] as const).map(item => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold border transition ${tab === item.id ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'analytics' ? <AnalyticsSuite notify={notify} /> : <SafetyCenter notify={notify} />}
    </div>
  )
}

/* 2. Importer & Optimizer */
function Importer({ notify }: { notify: (m: string) => void }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const incomingQuery = searchParams.get('q') ?? ''
  const { plan, requestUpgrade } = usePlan()
  const { products } = useStore()
  const [sanitizer, setSanitizer] = useState(true)
  const [filter, setFilter] = useState<'all' | SafetyBadge>('all')
  const [query, setQuery] = useState('')
  const [moqMode, setMoqMode] = useState<MoqMode>(() => {
    try { const v = window.localStorage.getItem('safedropship.moqMode.importer'); if (v === 'all' || v === 'single' || v === 'bulk') return v as MoqMode } catch { /* ignore */ }
    return 'all'
  })
  useEffect(() => { try { window.localStorage.setItem('safedropship.moqMode.importer', moqMode) } catch { /* ignore */ } }, [moqMode])

  /** The Chrome extension opens this page with ?importUrl=… pre-filled. */
  const incomingUrl = searchParams.get('importUrl') ?? ''

  const canImport = () => {
    if (plan.maxProducts !== null && products.length >= plan.maxProducts) {
      requestUpgrade(`The ${plan.name} plan allows ${plan.maxProducts.toLocaleString()} products. Upgrade to import more listings.`)
      return false
    }
    return true
  }

  const autoSwap = (id: string) => {
    apiService.products.update(id, { badge: 'safe', supplier: 'Verified Blind-Safe Factory (Auto-Swapped)' })
    notify('Auto-swapped to a verified blind-safe supplier')
  }

  const shown = products.filter(p => (filter === 'all' || p.badge === filter) && p.name.toLowerCase().includes(query.toLowerCase()) && (moqMode === 'all' || (moqMode === 'single' ? allowsSinglePiece(p.id) : isBulkSupplier(p.id))))

  return (
    <div className="space-y-5">
      <SectionHead title="Product Discovery & Supplier Optimizer" sub="Search AliExpress, 1688, CJ Dropshipping, Alibaba and DSers through the server-side sourcing API — open any result for images, variants, profit maths and a 1-click import to My Products." />
      <ShipFromToBar compact />

      <SupplierSearch notify={notify} initialQuery={incomingQuery} guard={canImport} onImported={id => navigate(`/dashboard/product/${id}`)} />

      <ImportByUrl
        key={incomingUrl}
        notify={notify}
        initialUrl={incomingUrl}
        autoRun={Boolean(incomingUrl)}
        guard={canImport}
        onImported={id => navigate(`/dashboard/product/${id}`)}
      />

      <div className="glass-card rounded-xl p-4 flex flex-wrap items-center gap-3">
        <Sparkles className="w-4 h-4 text-maroon-500" />
        <div className="flex-1 min-w-[200px]">
          <div className="text-sm font-semibold">AI Policy & Trademark Sanitizer</div>
          <div className="text-xs text-slate-400">Strip restricted brand words, watermarks and unauthorized trademarks before publishing.</div>
        </div>
        <button onClick={() => setSanitizer(!sanitizer)} className={`relative w-12 h-6 rounded-full transition ${sanitizer ? 'bg-emerald-500' : 'bg-slate-600'}`}>
          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${sanitizer ? 'left-6' : 'left-0.5'}`} />
        </button>
      </div>

      <MOQFilter value={moqMode} onChange={setMoqMode} />

      <div className="flex flex-wrap gap-2 items-center">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-900/70 border border-glassborder flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search imported products" className="bg-transparent text-sm outline-none flex-1 placeholder-slate-500" />
        </div>
        {(['all', 'safe', 'prep', 'risk'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-2 rounded-lg text-xs font-semibold border ${filter === f ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}>
            {f === 'all' ? 'All Products' : f === 'safe' ? 'Blind-Safe' : f === 'prep' ? 'Prep Route' : 'High Risk'}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {shown.map(p => {
          const meta = safetyMeta[p.badge]
          const Icon = badgeIcon[p.badge]
          const demand = demandLevel(p.demand.score)
          const open = () => navigate(`/dashboard/product/${p.id}`)
          return (
            <div key={p.id} role="button" tabIndex={0} onClick={open}
              onKeyDown={e => { if (e.key === 'Enter') open() }}
              className="glass-card rounded-xl overflow-hidden flex flex-col cursor-pointer hover:border-maroon-600/60 transition group">
              <div className="relative h-32 bg-navy-950 overflow-hidden">
                <img src={productPhoto(p)} alt={`${p.name} — supplier product photo`} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                <span className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-navy-950/85 border border-glassborder text-[10px] font-bold">
                  <Activity className="w-3 h-3 text-emerald-400" /> Demand {p.demand.score}
                </span>
                <span className={`absolute top-2 right-2 px-2 py-0.5 rounded-full bg-navy-950/85 border text-[10px] font-bold ${demand.cls}`}>{demand.short}</span>
              </div>
              <div className="p-4 flex flex-col flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-sm leading-snug">{p.name}</div>
                    <div className="text-[11px] text-slate-400 mt-1 truncate">{p.supplier}</div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      <span className="px-1.5 py-0.5 rounded border border-glassborder text-[9px] text-slate-300">{p.origin.hub} · {p.origin.country}</span>
                      {p.translation && <span className="px-1.5 py-0.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-[9px] font-bold text-emerald-400">EN lock</span>}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-base font-bold">${p.price.toFixed(2)}</div>
                    <div className="text-[10px] text-slate-500">cost ${p.cost.toFixed(2)}</div>
                  </div>
                </div>
                <div className={`mt-3 flex items-start gap-2 px-2.5 py-2 rounded-lg border text-[10px] font-semibold leading-snug ${meta.cls}`}>
                  <Icon className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {meta.short}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-3">
                  <span className={p.stock < 5 ? 'text-amber-400 font-semibold' : ''}>{p.stock} in stock</span>
                  <span className="text-emerald-400">{p.demand.trend} trend</span>
                </div>
                <div className="flex gap-2 mt-4">
                  <button onClick={e => { e.stopPropagation(); open() }} className="flex-1 py-2 rounded-lg maroon-btn text-white text-xs font-semibold">Open Product Intelligence</button>
                  {p.badge === 'risk' && (
                    <button onClick={e => { e.stopPropagation(); autoSwap(p.id) }} className="px-3 py-2 rounded-lg border border-amber-500/40 text-amber-300 text-xs font-semibold hover:bg-amber-500/10 transition">Auto-Swap</button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="pt-2">
        <CatalogGrid
          items={showcaseProducts.filter(p => (!query || p.name.toLowerCase().includes(query.toLowerCase()) || p.category.toLowerCase().includes(query.toLowerCase())) && (moqMode === 'all' || (moqMode === 'single' ? allowsSinglePiece(p.id) : isBulkSupplier(p.id))))}
          onOpen={id => navigate(`/dashboard/product/${id}`)}
          emptyHint="No catalog products match that search — try another keyword, category or sourcing hub."
        />
      </div>
    </div>
  )
}

/* 3. Smart Mapping */
function MappingEngine({ notify }: { notify: (m: string) => void }) {
  const { mappings: rows, products } = useStore()
  const [query, setQuery] = useState('')
  const [bundle, setBundle] = useState('BOGO')
  const [product, setProduct] = useState(products[0]?.name ?? '')
  const [fixed, setFixed] = useState('4.00')
  const [pct, setPct] = useState('20')
  const [rounding, setRounding] = useState('.99')

  const addBundle = () => {
    apiService.mappings.create({
      storeProduct: product,
      sku: `BUNDLE-${bundle.replace(/[^A-Z0-9]/gi, '')}-${rows.length + 1}`,
      primary: 'Shenzhen VoltTech Factory',
      backup: 'CJ Direct · Yiwu Hub',
      type: bundle,
      markup: `+$${fixed} + ${pct}% · ${rounding} rounding`,
    })
    notify(`${bundle} bundle created with automated markup`)
  }

  const shown = rows.filter(r => r.storeProduct.toLowerCase().includes(query.toLowerCase()) || r.sku.toLowerCase().includes(query.toLowerCase()))

  return (
    <div className="space-y-5">
      <SectionHead title="Smart Mapping & Bundle / BOGO Engine" sub="Map one store product to multiple backup suppliers and automate bundle markups." />

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-3 flex items-center gap-2"><Layers className="w-4 h-4 text-maroon-500" /> Bundle / BOGO Builder</div>
        <div className="grid md:grid-cols-5 gap-3">
          <label className="md:col-span-2 text-xs text-slate-400">Store Product
            <select value={product} onChange={e => setProduct(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm text-white outline-none">
              {products.map(p => <option key={p.id} className="bg-navy-900">{p.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">Bundle Type
            <select value={bundle} onChange={e => setBundle(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm text-white outline-none">
              {['BOGO', '2-Pack', '3-Pack', 'Multi-Pack'].map(b => <option key={b} className="bg-navy-900">{b}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">Fixed Markup ($)
            <input value={fixed} onChange={e => setFixed(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
          </label>
          <label className="text-xs text-slate-400">Markup (%)
            <input value={pct} onChange={e => setPct(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <span className="text-xs text-slate-400">Price rounding</span>
          {['.99', '.95', 'Nearest $1'].map(r => (
            <button key={r} onClick={() => setRounding(r)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${rounding === r ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}>{r}</button>
          ))}
          <button onClick={addBundle} className="ml-auto maroon-btn text-white text-sm font-semibold px-5 py-2.5 rounded-lg flex items-center gap-2"><Plus className="w-4 h-4" /> Create Bundle Mapping</button>
        </div>
      </div>

      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-900/70 border border-glassborder max-w-sm">
        <Search className="w-4 h-4 text-slate-400" />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Filter mappings by product or SKU" className="bg-transparent text-sm outline-none flex-1 placeholder-slate-500" />
      </div>

      <div className="glass-card rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead>
            <tr className="text-left text-slate-400 bg-navy-900/50">
              <th className="p-4">Store Product</th><th className="p-4">SKU</th><th className="p-4">Primary Supplier</th>
              <th className="p-4">Backup Supplier</th><th className="p-4">Type</th><th className="p-4">Markup Rule</th><th className="p-4">Status</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id} className="border-t border-glassborder">
                <td className="p-4 font-medium">{r.storeProduct}</td>
                <td className="p-4 text-xs text-slate-400">{r.sku}</td>
                <td className="p-4 text-xs">{r.primary}</td>
                <td className="p-4 text-xs">{r.backup}</td>
                <td className="p-4"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slateblue-600/20 text-slateblue-500">{r.type}</span></td>
                <td className="p-4 text-xs text-slate-300">{r.markup}</td>
                <td className="p-4"><span className="flex items-center gap-1 text-xs text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" /> Active</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* 4. Orders */
function OrdersPipeline({ notify }: { notify: (m: string) => void }) {
  const { plan, requestUpgrade } = usePlan()
  const routingUnlocked = plan.features.includes('repackRouting')
  const { orders } = useStore()
  const [stage, setStage] = useState<'all' | 0 | 1 | 2 | 3>('all')
  const [view, setView] = useState<'orders' | 'routing'>('orders')
  const [query, setQuery] = useState('')
  const [verify, setVerify] = useState<Order | null>(null)
  const [detail, setDetail] = useState<Order | null>(null)
  const [disputeOrder, setDisputeOrder] = useState<Order | null>(null)
  const [disputeTickets, setDisputeTickets] = useState<DisputeTicket[]>(() => {
    try { const raw = window.localStorage.getItem('safedropship.disputes'); if (raw) return JSON.parse(raw) } catch { /* ignore */ }
    return []
  })
  useEffect(() => { try { window.localStorage.setItem('safedropship.disputes', JSON.stringify(disputeTickets)) } catch { /* ignore */ } }, [disputeTickets])
  useEffect(() => {
    let cancelled = false
    fetchDisputeTickets().then(remote => {
      if (cancelled || !remote) return
      setDisputeTickets(remote as DisputeTicket[])
    })
    return () => { cancelled = true }
  }, [])

  const advance = (id: string) => apiService.orders.advance(id)

  const confirmTracking = () => {
    if (!verify) return
    apiService.orders.verify(verify.id)
    notify(`${verify.id} tracking verified by live carrier scan`)
    setVerify(null)
  }

  const shown = orders.filter(o => (stage === 'all' || o.stage === stage) && `${o.id} ${o.store} ${o.product} ${o.customer}`.toLowerCase().includes(query.toLowerCase()))

  return (
    <div className="space-y-5">
      <SectionHead title="Autopilot Orders & Prep Warehouse Routing" sub="Every order is blind-locked; unverified tracking can never sync to a marketplace." />

      <div className="flex flex-wrap gap-2">
        <button onClick={() => { setView('orders'); setStage('all') }} className={`px-3 py-2 rounded-lg text-xs font-semibold border ${view === 'orders' && stage === 'all' ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}>All Orders</button>
        {stageNames.map((s, i) => (
          <button key={s} onClick={() => { setView('orders'); setStage(i as 0 | 1 | 2 | 3) }} className={`px-3 py-2 rounded-lg text-xs font-semibold border ${view === 'orders' && stage === i ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}>
            {s} · {orders.filter(o => o.stage === i).length}
          </button>
        ))}
        <button
          onClick={() => {
            if (!routingUnlocked) { requestUpgrade(undefined, 'repackRouting'); return }
            setView(view === 'routing' ? 'orders' : 'routing')
          }}
          className={`ml-auto px-3 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 ${view === 'routing' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/50' : 'bg-navy-800 border-maroon-600/40 text-maroon-400 hover:bg-maroon-700/15'}`}
        >
          {routingUnlocked ? <Warehouse className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />} 3PL Warehouse Routing
          {!routingUnlocked && <span className="text-[9px] font-bold text-amber-400">LOCKED</span>}
        </button>
      </div>

      {view === 'routing' ? (
        <RepackRoutingPanel orders={orders} notify={notify} onClose={() => setView('orders')} />
      ) : (
      <>
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-navy-900/70 border border-glassborder max-w-sm">
        <Search className="w-4 h-4 text-slate-400" />
        <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search order, store, customer" className="bg-transparent text-sm outline-none flex-1 placeholder-slate-500" />
      </div>

      <div className="glass-card rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[1150px]">
          <thead>
            <tr className="text-left text-slate-400 bg-navy-900/50">
              <th className="p-4">Order</th><th className="p-4">Store</th><th className="p-4">Product</th>
              <th className="p-4">Total</th><th className="p-4">Blind-Shipping Lock</th><th className="p-4">Tracking</th>
              <th className="p-4">Dual-Language Lock</th><th className="p-4">Stock Buffer</th><th className="p-4">Action</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(o => (
              <tr key={o.id} className="border-t border-glassborder">
                <td className="p-4 font-semibold">
                  <button onClick={() => setDetail(o)} className="text-left hover:text-maroon-400 transition" title="Open order detail">
                    {o.id}
                    <div className="text-[10px] text-slate-500 font-normal">{o.customer}</div>
                  </button>
                </td>
                <td className="p-4 text-xs">{o.store}</td>
                <td className="p-4 text-xs max-w-[200px]">{o.product}<div className="text-[10px] text-slate-500">Qty {o.qty}</div></td>
                <td className="p-4 font-semibold">${o.total.toFixed(2)}</td>
                <td className="p-4">
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 w-fit">
                    <Lock className="w-3 h-3" /> Locked · No logo / invoice
                  </span>
                </td>
                <td className="p-4">
                  {o.verified
                    ? <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" /> {o.tracking}</span>
                    : <button onClick={() => setVerify(o)} className="text-[10px] font-bold text-amber-400 underline">{o.tracking === '—' ? 'Awaiting number' : 'Verify scan'}</button>}
                </td>
                <td className="p-4"><LockChip order={o} onOpen={() => setDetail(o)} /></td>
                <td className="p-4">
                  {o.stockLow
                    ? <span className="flex items-center gap-1 text-[10px] font-bold text-amber-400"><AlertTriangle className="w-3 h-3" /> Paused &lt;5 units</span>
                    : <span className="text-[10px] text-slate-500">Healthy</span>}
                </td>
                <td className="p-4 space-y-1">
                  {o.stage < 3
                    ? <button onClick={() => advance(o.id)} className="px-3 py-1.5 rounded-lg maroon-btn text-white text-[10px] font-bold">{o.stage === 1 && !o.verified ? 'Blocked: verify tracking' : 'Advance Stage'}</button>
                    : <span className="text-[10px] text-emerald-400 font-bold">Delivered</span>}
                  <button onClick={() => setDisputeOrder(o)} className="block px-3 py-1 rounded-lg border border-amber-500/40 text-amber-400 text-[10px] font-bold hover:bg-amber-500/10">Dispute</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {verify && (
        <Modal title="Valid-Tracking Gatekeeper" onClose={() => setVerify(null)}>
          <div className="space-y-3 text-sm">
            <div className="text-slate-400 text-xs">Order {verify.id} · {verify.store}</div>
            <div className="bg-navy-900/60 rounded-lg p-3 text-xs space-y-1">
              <div>Tracking number: <span className="font-semibold">{verify.tracking}</span></div>
              <div>Carrier: <span className="font-semibold">{verify.tracking.startsWith('DHL') ? 'DHL Express' : verify.tracking.startsWith('YUN') || verify.tracking.startsWith('YT') ? 'YunExpress' : verify.tracking.startsWith('FDX') ? 'FedEx' : verify.tracking.startsWith('INP') ? 'India Post' : 'Auto-detect'}</span></div>
              <div className="text-amber-400">Live carrier scan: awaiting first checkpoint confirmation.</div>
            </div>
            <p className="text-xs text-slate-400">Amazon, eBay and Flipkart require a valid scan before tracking sync. SafeDropship blocks sync until that scan is confirmed.</p>
            <button onClick={confirmTracking} className="w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold">Confirm Live Carrier Scan</button>
          </div>
        </Modal>
      )}

      {detail && <ComplianceDrawer order={detail} onClose={() => setDetail(null)} notify={notify} />}

      {disputeTickets.length > 0 && (
        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-400" /> Open dispute tickets ({disputeTickets.length})</div>
          <div className="space-y-2 text-xs">
            {disputeTickets.map(t => (
              <div key={t.id} className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-navy-900/50 border border-glassborder">
                <span className="font-semibold">{t.id}</span>
                <span className="text-slate-400">Order {t.orderId}</span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/40 font-bold">{t.issue}</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 font-bold">{t.refund}</span>
                <span className="ml-auto text-slate-500">{t.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <DisputeCenter open={!!disputeOrder} onClose={() => setDisputeOrder(null)} orderId={disputeOrder?.id ?? ''} onSubmit={(t) => { setDisputeTickets(prev => [t, ...prev]); void insertDisputeTicket(t); notify(`Dispute ${t.id} opened · ${t.refund}`) }} />
      </>
      )}
    </div>
  )
}

/* 5. RFQ Hub */
function RfqHub({ notify }: { notify: (m: string) => void }) {
  const { rfqs } = useStore()
  const [product, setProduct] = useState('')
  const [qty, setQty] = useState('1000')
  const [target, setTarget] = useState('')
  const [oem, setOem] = useState(true)
  const [statusFilter, setStatusFilter] = useState('all')

  const submit = () => {
    if (!product.trim()) { notify('Enter a product to request a quote'); return }
    apiService.rfqs.create({
      buyer: 'Your store · escrow protected',
      product,
      qty: Number(qty) || 0,
      unitPrice: Number(target) || 0,
      kind: 'B2B',
      oem,
      status: 'Escrow Secured',
    })
    setProduct(''); setTarget('')
    notify('RFQ submitted with escrow protection')
  }

  const shown = rfqs.filter(r => statusFilter === 'all' || r.status === statusFilter)

  return (
    <div className="space-y-5">
      <SectionHead title="B2B Wholesale & Custom RFQ Hub" sub="Bulk inventory, OEM packaging and tiered factory pricing with escrow protection." />

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold mb-3 flex items-center gap-2"><Factory className="w-4 h-4 text-maroon-500" /> Create Request For Quote</div>
          <div className="space-y-3">
            <label className="block text-xs text-slate-400">Product / Custom Requirement
              <input value={product} onChange={e => setProduct(e.target.value)} placeholder="e.g. Private label blender 400ml" className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-500" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">Quantity
                <input value={qty} onChange={e => setQty(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
              </label>
              <label className="text-xs text-slate-400">Target Unit Price ($)
                <input value={target} onChange={e => setTarget(e.target.value)} placeholder="4.80" className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-500" />
              </label>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input type="checkbox" checked={oem} onChange={e => setOem(e.target.checked)} className="accent-maroon-600" /> Request custom OEM / private-label packaging
            </label>
            <div className="flex items-center gap-2 text-[11px] text-emerald-400"><ShieldCheck className="w-4 h-4" /> Escrow Payment Protection included on every RFQ</div>
            <button onClick={submit} className="w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold flex items-center justify-center gap-2"><SendIcon /> Submit RFQ with Escrow</button>
          </div>
        </div>

        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold mb-3">Tiered Factory Pricing Slabs</div>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-400"><th className="py-2">Quantity</th><th className="py-2">Unit Price</th><th className="py-2">Savings</th></tr></thead>
            <tbody>
              {[['100 – 499', '$6.20', '—'], ['500 – 1,999', '$5.40', '13%'], ['2,000 – 9,999', '$4.80', '23%'], ['10,000+', '$4.10', '34%']].map(r => (
                <tr key={r[0]} className="border-t border-glassborder"><td className="py-2">{r[0]}</td><td className="py-2">{r[1]}</td><td className="py-2 text-emerald-400">{r[2]}</td></tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex items-center gap-2 text-xs text-slate-400"><DollarSign className="w-4 h-4 text-emerald-400" /> Escrow released only after delivery & tracking confirmation.</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-400 mr-1">Filter</span>
        {['all', 'Escrow Secured', 'Awaiting Quote'].map(f => (
          <button key={f} onClick={() => setStatusFilter(f)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${statusFilter === f ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}>{f === 'all' ? 'All RFQs' : f}</button>
        ))}
      </div>

      <div className="space-y-3">
        {shown.map(r => (
          <div key={r.id} className="glass-card rounded-xl p-4 flex flex-wrap items-center gap-4">
            <div className="flex-1 min-w-[200px]">
              <div className="font-semibold text-sm">{r.product}</div>
              <div className="text-xs text-slate-400 mt-0.5">{r.id} · Qty {r.qty.toLocaleString()} · Target ${r.unitPrice.toFixed(2)} · {r.oem ? 'OEM packaging' : 'Standard packaging'}</div>
            </div>
            <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${r.status === 'Escrow Secured' ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40' : 'bg-amber-500/15 text-amber-400 border border-amber-500/40'}`}>{r.status}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function SendIcon() {
  return <ArrowRight className="w-4 h-4" />
}

/* 6. FBA Center */
function FbaCenter({ notify }: { notify: (m: string) => void }) {
  const [shipments, setShipments] = useState<FbaShipment[]>([])
  const [factory, setFactory] = useState('Shenzhen VoltTech Factory')
  const [warehouse, setWarehouse] = useState('FBA US-East (PHL7)')
  const [units, setUnits] = useState('1000')
  const [checks, setChecks] = useState({ fnsku: true, poly: true, carton: false, suffocation: false })

  const generate = () => {
    const fnsku = `X${Math.random().toString(36).slice(2, 10).toUpperCase()}`
    setShipments(s => [{ id: `FBA-${7781 + s.length}`, factory, warehouse, units: Number(units) || 0, fnsku, status: 'Labels Generated' }, ...s])
    notify(`FNSKU ${fnsku} labels generated`)
  }

  const checklist = [
    { key: 'fnsku' as const, label: 'FNSKU barcode labels applied' },
    { key: 'poly' as const, label: 'Poly-bagging completed' },
    { key: 'carton' as const, label: 'Carton prep & weight check' },
    { key: 'suffocation' as const, label: 'Suffocation warning labels' },
  ]
  const done = checklist.filter(c => checks[c.key]).length

  return (
    <div className="space-y-5">
      <SectionHead title="Amazon FBA & Prep Center Manager" sub="Factory-to-FBA shipment planning with FNSKU labels, poly-bagging and carton prep." />

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-3 flex items-center gap-2"><Warehouse className="w-4 h-4 text-maroon-500" /> New Factory-to-FBA Shipment</div>
        <div className="grid md:grid-cols-3 gap-3">
          <label className="text-xs text-slate-400">Factory
            <select value={factory} onChange={e => setFactory(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm text-white outline-none">
              {['Shenzhen VoltTech Factory', 'CJ Direct · Yiwu Hub', 'Guangzhou FitLine Co.', '1688 · HomeLife Factory'].map(f => <option key={f} className="bg-navy-900">{f}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">Amazon FBA Warehouse
            <select value={warehouse} onChange={e => setWarehouse(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm text-white outline-none">
              {['FBA US-East (PHL7)', 'FBA US-West (ONT8)', 'FBA UK (BHX4)', 'FBA Germany (LEJ1)', 'FBA India (BLR7)'].map(w => <option key={w} className="bg-navy-900">{w}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">Units
            <input value={units} onChange={e => setUnits(e.target.value)} className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
          </label>
        </div>
        <button onClick={generate} className="mt-4 maroon-btn text-white text-sm font-semibold px-5 py-2.5 rounded-lg">Generate FNSKU Labels & Plan Shipment</button>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold mb-3 flex items-center justify-between">Prep Checklist <span className="text-xs text-emerald-400">{done}/4 complete</span></div>
          <div className="h-1.5 rounded-full bg-navy-800 mb-4 overflow-hidden"><div className="h-full bg-emerald-400 transition-all" style={{ width: `${(done / 4) * 100}%` }} /></div>
          <div className="space-y-2">
            {checklist.map(c => (
              <label key={c.key} className="flex items-center gap-2 p-3 rounded-lg bg-navy-900/50 border border-glassborder text-sm cursor-pointer">
                <input type="checkbox" checked={checks[c.key]} onChange={() => setChecks(v => ({ ...v, [c.key]: !v[c.key] }))} className="accent-emerald-500" /> {c.label}
              </label>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold mb-3">FNSKU Label Preview</div>
          <div className="bg-white text-navy-900 rounded-lg p-4 max-w-[280px]">
            <div className="text-[10px] font-bold">AMAZON FBA · SAFEDROPSHIP PREP</div>
            <div className="my-2 h-10 bg-[repeating-linear-gradient(90deg,#000_0_2px,#fff_2px_4px)]" />
            <div className="font-mono text-sm font-bold">{shipments[0]?.fnsku ?? 'X0048KQ2P1'}</div>
            <div className="text-[10px] mt-1">FNSKU · {warehouse}</div>
          </div>
          <div className="text-xs text-slate-400 mt-3">Generated labels are attached at the prep center before carton sealing.</div>
        </div>
      </div>

      <div className="glass-card rounded-xl overflow-x-auto">
        <div className="p-4 font-semibold border-b border-glassborder">Active FBA Shipments</div>
        <table className="w-full text-sm min-w-[720px]">
          <thead><tr className="text-left text-slate-400 bg-navy-900/40"><th className="p-4">Shipment</th><th className="p-4">Factory</th><th className="p-4">Warehouse</th><th className="p-4">Units</th><th className="p-4">FNSKU</th><th className="p-4">Status</th></tr></thead>
          <tbody>
            {shipments.length === 0 && (
              <tr className="border-t border-glassborder">
                <td colSpan={6} className="p-6 text-center text-xs text-slate-500">No FBA shipments yet — generate labels above to start one.</td>
              </tr>
            )}
            {shipments.map(s => (
              <tr key={s.id} className="border-t border-glassborder">
                <td className="p-4 font-semibold">{s.id}</td><td className="p-4 text-xs">{s.factory}</td><td className="p-4 text-xs">{s.warehouse}</td>
                <td className="p-4">{s.units.toLocaleString()}</td><td className="p-4 font-mono text-xs">{s.fnsku}</td>
                <td className="p-4"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slateblue-600/20 text-slateblue-500">{s.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* 7. Safety Center */
function SafetyCenter({ notify }: { notify: (m: string) => void }) {
  const { settings: toggles, stores, rules: pricingRules } = useStore()

  const [blindRepack, setBlindRepack] = useState<boolean>(() => {
    try { const v = window.localStorage.getItem('safedropship.blindRepack.safety'); if (v !== null) return v === 'true' } catch { /* ignore */ }
    return true
  })
  useEffect(() => { try { window.localStorage.setItem('safedropship.blindRepack.safety', String(blindRepack)) } catch { /* ignore */ } }, [blindRepack])

  const [confirmReset, setConfirmReset] = useState(false)

  const rules = [
    { key: 'blind' as const, title: 'Strict Blind-Shipping Enforcement', desc: 'Attach a mandatory "No Supplier Logo / No Invoice / No Promo Insert" lock to every order.' },
    { key: 'tracking' as const, title: 'Valid-Tracking Gatekeeper', desc: 'Block unverified tracking from syncing to Amazon/eBay/Flipkart until a live carrier scan.' },
    { key: 'buffer' as const, title: 'Zero-Cancellation Stock Buffer (<5 units)', desc: 'Pause listings automatically when supplier inventory drops below 5 units.' },
    { key: 'sanitizer' as const, title: 'AI Policy & Trademark Sanitizer', desc: 'Strip restricted keywords, supplier watermarks and third-party brands before listing.' },
  ]

  return (
    <div className="space-y-5">
      <SectionHead title="Account Safety Center & Multi-Store Settings" sub="Master protection toggles, store connections and saved pricing rules." />

      <div className="glass-card rounded-xl p-5">
        <div className="flex items-center gap-2 mb-1">
          <Shield className="w-5 h-5 text-emerald-400" />
          <div className="font-semibold">SafeDropship Shield</div>
          <span className="ml-auto text-xs text-emerald-400 font-semibold">100% Policy Safe</span>
        </div>
        <div className="text-xs text-slate-400 mb-4">Seller Account Protection Rules — active by default.</div>
        <div className="space-y-3">
          {rules.map(r => (
            <div key={r.key} className="flex items-center justify-between gap-4 p-4 rounded-lg bg-navy-900/50 border border-glassborder">
              <div className="flex-1">
                <div className="text-sm font-semibold flex items-center gap-2">{r.title} {toggles[r.key] && <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />}</div>
                <div className="text-xs text-slate-400 mt-0.5">{r.desc}</div>
              </div>
              <button onClick={() => { apiService.settings.toggle(r.key); notify(`${r.title} ${toggles[r.key] ? 'disabled' : 'enabled'}`) }}
                className={`relative w-12 h-6 rounded-full transition shrink-0 ${toggles[r.key] ? 'bg-emerald-500' : 'bg-slate-600'}`}>
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${toggles[r.key] ? 'left-6' : 'left-0.5'}`} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-1 flex items-center gap-2"><Lock className="w-4 h-4 text-maroon-500" /> Secure Store Connections</div>
        <div className="text-xs text-slate-400 mb-4">One tap opens the marketplace's own approval screen. SafeDropship never asks for a token, key or secret.</div>
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-navy-900/50 border border-glassborder">
          <div className="w-40 text-sm font-medium">Amazon SP-API</div>
          <div className="flex-1 min-w-[180px] text-[11px] text-slate-400">{stores.filter(store => store.connected).length} channel(s) connected · tokens stay on SafeDropship servers</div>
          <button onClick={() => { void connectAmazonStore().catch(() => notify('Could not open the Amazon consent screen')) }} className="px-4 py-2 rounded-lg maroon-btn text-white text-xs font-semibold">
            Connect with Amazon
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {[
          { t: 'Connected Stores', v: `${stores.filter(store => store.connected).length} active`, d: stores.map(store => store.name).join(' · '), i: Store },
          { t: 'Escrow Protection', v: 'Enabled', d: 'Buyer & supplier funds held until delivery', i: ShieldCheck },
          { t: 'System Status', v: 'All nodes operational', d: '24/7 cloud nodes · 99.99% uptime', i: Zap },
        ].map(x => {
          const Icon = x.i
          return (
            <div key={x.t} className="glass-card rounded-xl p-4">
              <Icon className="w-5 h-5 text-emerald-400 mb-2" />
              <div className="text-sm font-semibold">{x.t}</div>
              <div className="text-sm text-emerald-400 font-bold mt-1">{x.v}</div>
              <div className="text-xs text-slate-400 mt-0.5">{x.d}</div>
            </div>
          )
        })}
      </div>

      <PaymentGatewayConfig notify={notify} />

      <BlindRepackToggle enabled={blindRepack} onChange={setBlindRepack} size="small" />

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold flex items-center gap-2"><DollarSign className="w-4 h-4 text-maroon-500" /> Saved DSers-style pricing & shipping rules</div>
        <div className="text-xs text-slate-400 mt-1 mb-4">These rules drive the native product page price and shipping automatically. Every edit is saved to this browser.</div>
        <div className="space-y-3">
          {pricingRules.map((rule: PricingRule) => (
            <div key={rule.id} className="p-3 rounded-lg bg-navy-900/50 border border-glassborder">
              <div className="flex flex-wrap items-end gap-3">
                <div className="text-xs font-semibold min-w-[140px]">{rule.name}</div>
                <label className="text-[10px] text-slate-500">Markup (%)
                  <input value={rule.markupPct} onChange={e => apiService.rules.update(rule.id, { markupPct: Number(e.target.value) || 0 })} inputMode="numeric" className="mt-1 w-20 block px-2.5 py-1.5 rounded-lg bg-navy-950/70 border border-glassborder text-xs outline-none" />
                </label>
                <label className="text-[10px] text-slate-500">Fixed ($)
                  <input value={rule.fixed} onChange={e => apiService.rules.update(rule.id, { fixed: Number(e.target.value) || 0 })} inputMode="decimal" className="mt-1 w-20 block px-2.5 py-1.5 rounded-lg bg-navy-950/70 border border-glassborder text-xs outline-none" />
                </label>
                <label className="text-[10px] text-slate-500">Shipping ($)
                  <input value={rule.shipping} onChange={e => apiService.rules.update(rule.id, { shipping: Number(e.target.value) || 0 })} inputMode="decimal" className="mt-1 w-20 block px-2.5 py-1.5 rounded-lg bg-navy-950/70 border border-glassborder text-xs outline-none" />
                </label>
                <label className="text-[10px] text-slate-500">Rounding
                  <select value={rule.rounding} onChange={e => apiService.rules.update(rule.id, { rounding: e.target.value as PricingRule['rounding'] })} className="mt-1 block px-2 py-1.5 rounded-lg bg-navy-950/70 border border-glassborder text-xs text-white outline-none">
                    {['.99', '.95', '$1'].map(option => <option key={option} value={option} className="bg-navy-900">{option}</option>)}
                  </select>
                </label>
                <div className="ml-auto text-[10px] text-slate-400">At $10 cost → <span className="text-emerald-400 font-semibold">${applyRule(rule, 10).price.toFixed(2)}</span></div>
              </div>
              <div className="text-[10px] text-slate-500 mt-2">{ruleLabel(rule)}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold flex items-center gap-2"><Store className="w-4 h-4 text-maroon-500" /> Store connections</div>
        <div className="text-xs text-slate-400 mt-1 mb-4">Connected stores receive pushes from the product page and feed the order pipeline. Changes persist across reloads.</div>
        <div className="grid sm:grid-cols-2 gap-2">
          {stores.map(store => (
            <button key={store.id} onClick={() => { apiService.stores.toggle(store.id); notify(`${store.name} ${store.connected ? 'disconnected' : 'connected'}`) }}
              className={`flex items-center gap-3 p-3 rounded-lg border text-left transition ${store.connected ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-navy-900/50 border-glassborder hover:border-slate-500/50'}`}>
              <span className={`w-2 h-2 rounded-full shrink-0 ${store.connected ? 'bg-emerald-400' : 'bg-slate-500'}`} />
              <span className="flex-1 min-w-0">
                <span className="block text-xs font-semibold">{store.name}</span>
                <span className="block text-[10px] text-slate-400">{store.region}{store.connected ? ` · ${store.orders30d} orders / 30d` : ' · offline'}</span>
              </span>
              <span className={`text-[10px] font-bold ${store.connected ? 'text-emerald-400' : 'text-slate-400'}`}>{store.connected ? 'Connected' : 'Connect'}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold flex items-center gap-2"><RefreshCw className="w-4 h-4 text-red-400" /> Reset demo data</div>
        <div className="text-xs text-slate-400 mt-1 mb-4">Restores the seeded catalog, pricing rules, store connections, orders, supplier listings and prep parcels. Imported products and custom rules are removed.</div>
        {confirmReset ? (
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => { apiService.reset(); setConfirmReset(false); notify('Demo data reset · seeded workspace restored') }} className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold">Yes, reset everything</button>
            <button onClick={() => setConfirmReset(false)} className="px-4 py-2 rounded-lg border border-glassborder text-xs font-semibold">Cancel</button>
          </div>
        ) : (
          <button onClick={() => setConfirmReset(true)} className="px-4 py-2 rounded-lg border border-red-500/40 text-red-300 text-xs font-semibold hover:bg-red-500/10 transition">Reset Demo Data</button>
        )}
      </div>
    </div>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="glass-card rounded-2xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div className="font-semibold">{title}</div>
          <button onClick={onClose} className="p-1 hover:bg-white/10 rounded"><X className="w-5 h-5" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
