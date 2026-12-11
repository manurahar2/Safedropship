import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Search, ShieldCheck, X } from 'lucide-react'
import {
  PremiumContext, CURRENCIES, type CurrencyCode, type Language, type PremiumUser,
} from './context'
import { useThemeEngine } from './theme'
import { useLiteAttribute } from './network'
import { type CollectionId, type SupplierId, type TrendProduct } from './catalog'
import { liveProductById } from './live'
import { KEYS, useStored } from './store'
import { apiService } from '../data/apiService'
import { AUTH_CHANGED_EVENT, getCurrentUserId, readSession, signOutUser } from '../data/authService'
import { useStore } from '../data/useStore'
import TopBar from './TopBar'
import CategoryStrip from './CategoryStrip'
import SideNav from './SideNav'
import { viewLabel } from './viewLabels'
import Footer from './Footer'
import SearchView from './SearchView'
import BackdropVideo from '../components/BackdropVideo'
import { shopifyReturnedStore } from './storeConnections'
import { useWorkspaceSync } from './persistence'
import AppErrorBoundary from '../components/AppErrorBoundary'

/* ------------------------------------------------------------------ chunks */
/* Every dashboard section is its own download, fetched the first time the
   seller opens it: the results page carries the shell and the grid, never the
   wallet, the seller centre, the analytics tables or the app workspace. */
const HomeView = lazy(() => import('./HomeView'))
const TrendingGrid = lazy(() => import('./TrendingGrid'))
const SellerCenter = lazy(() => import('./SellerCenter'))
const AppStoreModal = lazy(() => import('./AppStoreModal'))
const ProductModal = lazy(() => import('./ProductModal'))
const AuthModals = lazy(() => import('./AuthModals'))
const StoreConnectionCenter = lazy(() => import('./StoreConnectionCenter'))
const AdminPanelView = lazy(() => import('./AdminPanelView'))
const AiAssistant = lazy(() => import('./AiAssistant'))
const ImportListView = lazy(() => import('./OperationsViews').then(module => ({ default: module.ImportListView })))
const TrackingView = lazy(() => import('./OperationsViews').then(module => ({ default: module.TrackingView })))
const OpenOrdersView = lazy(() => import('./OperationsViews').then(module => ({ default: module.OpenOrdersView })))
const AppWorkspaceView = lazy(() => import('./OperationsViews').then(module => ({ default: module.AppWorkspaceView })))

/** One module, one chunk: whichever section opens first fetches that file. */
const workspaceSection = <Name extends keyof typeof import('./WorkspaceViews')>(name: Name) =>
  lazy(async () => {
    const module = await import('./WorkspaceViews')
    return { default: module[name] as ComponentType<Record<string, unknown>> }
  })

const ActivityView = workspaceSection('ActivityView')
const BrandsView = workspaceSection('BrandsView')
const CartView = workspaceSection('CartView')
const CommunityView = workspaceSection('CommunityView')
const CustomizationView = workspaceSection('CustomizationView')
const DisputesView = workspaceSection('DisputesView')
const FavoritesView = workspaceSection('FavoritesView')
const FulfillmentView = workspaceSection('FulfillmentView')
const InventoryView = workspaceSection('InventoryView')
const MyProductsView = workspaceSection('MyProductsView')
const OrdersView = workspaceSection('OrdersView')
const PackagingView = workspaceSection('PackagingView')
const PrimeView = workspaceSection('PrimeView')
const ShippingCalculatorView = workspaceSection('ShippingCalculatorView')
const SourcingView = workspaceSection('SourcingView')
const StoreProductsView = workspaceSection('StoreProductsView')
const StoresView = workspaceSection('StoresView')
const SubscribeServiceView = workspaceSection('SubscribeServiceView')
const ThreePLView = workspaceSection('ThreePLView')
const TicketView = workspaceSection('TicketView')
const WalletView = workspaceSection('WalletView')

/** Shown while a section chunk is still arriving: static, no animation. */
function SectionSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-live="polite" aria-label="Opening this section">
      <div className="h-5 w-40 rounded bg-slate-200/70" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map(index => <div key={index} className="h-32 rounded-xl bg-slate-200/50" />)}
      </div>
    </div>
  )
}

function accountIdFor(email: string): string {
  let hash = 0
  for (let index = 0; index < email.length; index += 1) hash = (hash * 31 + email.charCodeAt(index)) >>> 0
  return `SD-${hash.toString(36).toUpperCase().padStart(8, '0').slice(0, 8)}`
}

export default function PremiumApp({ initialView = 'home', initialQuery = '' }: { initialView?: string; initialQuery?: string }) {
  const auth = useStore().auth
  const navigate = useNavigate()
  const location = useLocation()
  const theme = useThemeEngine()
  /* Save-Data / 2G-3G turns off the video, the blur and the long transitions. */
  useLiteAttribute()
  /* A dashboard section opened from the results page carries its name in `?v=`,
     so the URL and the visible page never disagree. */
  const [view, setView] = useState(() => { const params = new URLSearchParams(window.location.search); return params.get('v') ?? params.get('section') ?? initialView })
  const [rail, setRail] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  /* The address bar owns the section: a pasted `?v=` link, an older `?section=`
     link and a back/forward press all open the section they name instead of
     dropping the customer on the dashboard home. Adjusted during render, so the
     pane never paints the previous section for a frame. */
  const routeView = location.pathname === '/search'
    ? null
    : new URLSearchParams(location.search).get('v') ?? new URLSearchParams(location.search).get('section')
  const [lastRouteView, setLastRouteView] = useState<string | null>(routeView)
  if (routeView !== null && routeView !== lastRouteView) {
    setLastRouteView(routeView)
    if (routeView !== view) setView(routeView)
  }

  const [query, setQuery] = useState(initialQuery)
  const [searchTick, setSearchTick] = useState(0)
  const [searchBusy, setSearchBusy] = useState(false)
  const [collection, setCollection] = useState<CollectionId | 'all'>('all')
  const [supplierFilter, setSupplierFilter] = useState<SupplierId | 'all'>('all')
  const [currency, setCurrency] = useStored<CurrencyCode>(KEYS.currency, 'USD')
  const [language, setLanguage] = useStored<Language>(KEYS.language, 'English')
  const [sessionUser, setSessionUser] = useState<PremiumUser | null>(null)
  const [product, setProduct] = useState<TrendProduct | null>(null)
  const [appStore, setAppStore] = useState<{ open: boolean; tab: 'all' | 'installed' }>({ open: false, tab: 'all' })
  const [storeCenter, setStoreCenter] = useState<{ open: boolean; platformId?: string }>({ open: false })
  const [authMode, setAuthMode] = useState<'login' | 'register' | null>(null)
  const [info, setInfo] = useState<{ title: string; body: string[] } | null>(null)
  const [toast, setToast] = useState(() => (
    shopifyReturnedStore
      ? `${shopifyReturnedStore.name} authorized · products can now be pushed to Shopify`
      : ''
  ))
  const toastTimer = useRef<number | null>(null)

  /* The import list, favourites, pricing rule and stores follow the account. */
  useWorkspaceSync(getCurrentUserId())

  const notify = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 3000)
  }, [])

  useEffect(() => () => { if (toastTimer.current) window.clearTimeout(toastTimer.current) }, [])


  useEffect(() => {
    const openProduct = (event: Event) => {
      const id = (event as CustomEvent<string>).detail
      const found = liveProductById(id)
      if (found) setProduct(found)
    }
    const logout = () => {
      apiService.auth.signOut()
      setSessionUser(null)
      void signOutUser()
      notify('Signed out of Safe Dropship')
    }
    window.addEventListener('safedropship:open-product', openProduct)
    window.addEventListener('safedropship:logout', logout)
    return () => {
      window.removeEventListener('safedropship:open-product', openProduct)
      window.removeEventListener('safedropship:logout', logout)
    }
  }, [notify])

  /* Refresh par login wapas lao: Firebase session mirror (readSession) se
     workspace auth dobara bharo agar kabhi khaali ho. Yeh sirf padhta hai,
     kabhi session saaf nahi karta — logout sirf explicit sign-out par hota hai. */
  useEffect(() => {
    const restore = () => {
      if (apiService.getState().auth) return
      const session = readSession()
      if (!session?.user?.email) return
      const meta = session.user.user_metadata
      apiService.auth.signIn({
        name: meta?.name ?? session.user.email.split('@')[0],
        email: session.user.email,
        role: (meta?.role as 'seller' | 'supplier' | 'prep') ?? 'seller',
        company: meta?.company,
      })
    }
    restore()
    window.addEventListener(AUTH_CHANGED_EVENT, restore)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, restore)
  }, [])

  const user: PremiumUser | null = auth
    ? { name: auth.name, email: auth.email, id: accountIdFor(auth.email || auth.name), role: auth.role }
    : sessionUser

  const currencyMeta = CURRENCIES.find(item => item.code === currency) ?? CURRENCIES[0]
  const fmt = useCallback(
    (usd: number) => `${currencyMeta.symbol}${(usd * currencyMeta.rate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    [currencyMeta],
  )

  const go = useCallback((next: string) => {
    if (next === 'install-app') { setAppStore({ open: true, tab: 'all' }); return }
    setView(next)
    setMobileOpen(false)
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 0)
    /* Leaving the results route keeps the address bar truthful. */
    if ((location.pathname === '/search' || location.pathname === '/dashboard') && next !== 'search') {
      navigate(`/dashboard?v=${encodeURIComponent(next)}`, { replace: true })
    }
  }, [navigate, location.pathname])

  const openAppStore = useCallback((tab: 'all' | 'installed' = 'all') => setAppStore({ open: true, tab }), [])
  const openStoreCenter = useCallback((platformId?: string) => setStoreCenter({ open: true, platformId }), [])

  /** Global search always opens its own results page, never the dashboard. */
  const search = useCallback((term: string) => {
    const trimmed = term.trim()
    setQuery(trimmed)
    setCollection('all')
    setView('search')
    setMobileOpen(false)
    setSearchTick(current => current + 1)
    const target = `/search${trimmed ? `?q=${encodeURIComponent(trimmed)}` : ''}`
    navigate(target, { replace: location.pathname === '/search' })
  }, [navigate, location.pathname])

  /* Back/forward on the results route updates the box and reads that keyword.
     Adjusted during render, so the input never paints a stale term for a frame. */
  const routeQuery = location.pathname === '/search'
    ? new URLSearchParams(location.search).get('q') ?? ''
    : null
  const [lastRouteQuery, setLastRouteQuery] = useState<string | null>(routeQuery)
  if (routeQuery !== null && routeQuery !== lastRouteQuery) {
    setLastRouteQuery(routeQuery)
    if (routeQuery !== query) {
      setQuery(routeQuery)
      setView('search')
      setSearchTick(current => current + 1)
    }
  }

  const openInfo = useCallback((title: string, body: string[]) => setInfo({ title, body }), [])
  const openAuth = useCallback((mode: 'login' | 'register') => setAuthMode(mode), [])
  const openProduct = useCallback((next: TrendProduct) => setProduct(next), [])

  const signedIn = (next: PremiumUser) => {
    apiService.auth.signIn({ name: next.name, email: next.email, role: 'seller' })
    setSessionUser(next)
  }

  const toggleSidebar = () => {
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches) setRail(current => !current)
    else setMobileOpen(current => !current)
  }

  const collectionLabel = collection === 'all'
    ? 'Top Trending Worldwide Products'
    : `${collection.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join(' ')} Products`

  /* The results route is a page of its own, not the dashboard with a grid on it. */
  const bareSearch = view === 'search'

  const renderView = () => {
    if (view.startsWith('app:')) return <AppWorkspaceView appId={view.slice(4)} />
    switch (view) {
      case 'admin-panel': return <AdminPanelView />
      case 'settings': return <SellerCenter />
      case 'search': return <SearchView />
      case 'import-list': return <ImportListView />
      case 'tracking': return <TrackingView />
      case 'open-orders': return <OpenOrdersView />
      case 'products':
        return (
          <div>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">Products</h1>
                <p className="text-[11.5px] text-slate-500">Search every supplier feed and import a product straight to your store.</p>
              </div>
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Filter products" className="w-44 bg-transparent text-[11px] outline-none" />
              </div>
            </div>
            <TrendingGrid />
          </div>
        )
      case 'brands': return <BrandsView />
      case 'sourcing': return <SourcingView />
      case 'stores': return <StoresView />
      case 'agents': return <CommunityView kind="agents" />
      case 'mentors': return <CommunityView kind="mentors" />
      case 'elites': return <CommunityView kind="elites" />
      case 'my-products': return <MyProductsView />
      case 'favorites': return <FavoritesView />
      case 'store-products': return <StoreProductsView />
      case 'inventory': return <InventoryView />
      case 'packaging': return <PackagingView />
      case 'customization': return <CustomizationView />
      case 'cart': return <CartView />
      case 'orders': return <OrdersView />
      case 'store-orders': return <OrdersView scope="store" />
      case 'sample-orders': return <OrdersView scope="sample" />
      case 'wholesale-orders': return <OrdersView scope="wholesale" />
      case 'inventory-orders': return <OrdersView scope="inventory" />
      case 'fulfillment-status': return <FulfillmentView tab="status" />
      case 'warehouse-videos': return <FulfillmentView tab="videos" />
      case 'undelivered': return <OrdersView scope="undelivered" />
      case 'disputes': return <DisputesView />
      case 'subscribe-service': return <SubscribeServiceView />
      case '3pl': return <ThreePLView />
      case 'wallet': return <WalletView />
      case 'ticket': return <TicketView />
      case 'prime': return <PrimeView />
      case 'shipping-calc': return <ShippingCalculatorView />
      case 'activity': return <ActivityView />
      default: return <HomeView />
    }
  }

  return (
    <PremiumContext.Provider value={{
      notify, currency, setCurrency, language, setLanguage, fmt, view, go, collection, setCollection,
      query, setQuery, search, searchBusy, setSearchBusy, searchTick, supplierFilter, setSupplierFilter,
      openProduct, openAppStore, openStoreCenter, openInfo, theme,
      user, setUser: setSessionUser, openAuth,
    }}>
      <div className="sd-shell sd-shell-on-video flex h-dvh flex-col overflow-hidden">
        {/* Results are their own page: a slim search bar and the grid, without
            the dashboard sidebar, category strip or footer. */}
        {bareSearch ? (
          <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2.5 lg:px-5">
            <span className="flex items-center gap-1.5 text-[13px] font-extrabold text-slate-900">
              <span className="flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-black text-white" style={{ background: 'var(--sd-s)' }}>S</span>
              SafeDropship
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">Product search</span>
            <div className="ml-auto flex items-center gap-1.5">
              <button onClick={() => openAppStore('installed')} className="sd-btn sd-btn-ghost !py-1.5 !text-[11px]">My apps</button>
              <button onClick={() => go('home')} className="sd-btn sd-btn-ghost !py-1.5 !text-[11px]">Back to dashboard</button>
            </div>
          </header>
        ) : (
          <>
            <TopBar onToggleSidebar={toggleSidebar} rail={rail} />
            <CategoryStrip />
          </>
        )}

        <div className="relative flex min-h-0 flex-1">
          {/* The café clip belongs to this pane only: the header and category line
              above it stay solid, so no video is ever drawn over the nav. */}
          <BackdropVideo tone="light" variant="dashboard" scope="panel" />
          {!bareSearch && <SideNav rail={rail} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />}

          <main className="relative z-10 min-w-0 flex-1 overflow-y-auto">
            <div className={`mx-auto w-full max-w-[1700px] px-3 pt-4 lg:px-5 ${bareSearch ? 'pb-10 lg:pb-6' : 'pb-20 lg:pb-4'}`}>
              {/* One section failing must never blank the shell: it asks to be retried
                  while the sidebar and header stay usable. Keyed by view, so opening
                  another section clears the error. */}
              <AppErrorBoundary key={view} compact label={viewLabel(view)}>
                <Suspense fallback={<SectionSkeleton />}>{renderView()}</Suspense>
              </AppErrorBoundary>
              {view === 'home' && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-500" />
                  <span className="text-[10.5px] text-slate-600">Showing the <span className="font-bold">{collectionLabel}</span> feed{query ? ` for “${query}”` : ''} · {theme.palette.name} palette active</span>
                  <button onClick={() => go('prime')} className="ml-auto flex items-center gap-1 text-[10.5px] font-bold text-[color:var(--sd-s)]">Unlock Prime <ArrowRight className="h-3 w-3" /></button>
                </div>
              )}
            </div>
            {!bareSearch && <Footer />}
          </main>
        </div>

        <Suspense fallback={null}><AiAssistant /></Suspense>

        {toast && (
          <div className="fixed bottom-5 left-1/2 z-[100] flex max-w-[92vw] -translate-x-1/2 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-2.5 text-[11.5px] font-semibold text-slate-800 shadow-2xl">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" /> {toast}
          </div>
        )}

        <Suspense fallback={null}>
          {appStore.open && <AppStoreModal initialTab={appStore.tab} onClose={() => setAppStore({ open: false, tab: appStore.tab })} />}
          {storeCenter.open && <StoreConnectionCenter initialPlatform={storeCenter.platformId} onClose={() => setStoreCenter({ open: false })} />}
          {product && <ProductModal product={product} onClose={() => setProduct(null)} />}
          {authMode && <AuthModals mode={authMode} onClose={() => setAuthMode(null)} onSignedIn={signedIn} />}
        </Suspense>

        {info && (
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-3" onClick={() => setInfo(null)}>
            <div className="sd-card w-full max-w-lg p-5" onClick={event => event.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-extrabold text-slate-900">{info.title}</h2>
                <button onClick={() => setInfo(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="h-4 w-4" /></button>
              </div>
              <div className="mt-2 space-y-2">
                {info.body.map((paragraph, index) => <p key={index} className="text-[11.5px] leading-relaxed text-slate-600">{paragraph}</p>)}
              </div>
              <button onClick={() => setInfo(null)} className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}>Got it</button>
            </div>
          </div>
        )}
      </div>
    </PremiumContext.Provider>
  )
}
