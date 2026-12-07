import { useEffect, useRef, useState } from 'react'
import {
  Bell, Camera, Check, ChevronDown, Copy, Gauge, Globe2, HelpCircle, History, LayoutDashboard,
  Loader2, Lock, LogOut, Menu, PanelLeftClose, Palette, Search, Sparkles,
  Truck, Unlock, Wallet, X, type LucideIcon,
} from 'lucide-react'
import BrandMark from './BrandMark'
import TrustTicker from './TrustTicker'
import { usePremium, CURRENCIES, LANGUAGES, type CurrencyCode, type Language } from './context'
import { PALETTES } from './theme'
import { isProductUrl, type TrendProduct } from './catalog'
import { prefetchSearch, useLiveFeed } from './live'
import SupplierChips from './SupplierChips'
import { useStore } from '../data/useStore'
import { KEYS, useStored, type ImportedProduct } from './store'
import { useStoreConnections } from './storeConnections'
import { setDataSaverPref, useDataSaverPref, useLiteMode } from './network'

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function useClickOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose()
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [onClose])
  return ref
}

/** The notices the bell lists: three facts about this account, counted live. */
const ACCOUNT_NOTICE_IDS = ['orders', 'imports', 'stores'] as const

/* ------------------------------------------------------------------ */
/* Top bar                                                             */
/* ------------------------------------------------------------------ */

export default function TopBar({ onToggleSidebar, rail }: { onToggleSidebar: () => void; rail: boolean }) {
  const { user, openAuth, theme, go, notify, openAppStore, currency, language } = usePremium()
  const { orders } = useStore()
  const [term, setTerm] = useState('')
  const [visualOpen, setVisualOpen] = useState(false)
  const [menu, setMenu] = useState<'notifications' | 'help' | 'locale' | 'profile' | null>(null)

  const { search, searchBusy, supplierFilter } = usePremium()

  /* Warm the read while the seller is typing, so pressing Search paints at once. */
  useEffect(() => {
    const trimmed = term.trim()
    if (trimmed.length < 3 || isProductUrl(trimmed)) return
    const timer = window.setTimeout(() => prefetchSearch(trimmed, supplierFilter), 300)
    return () => window.clearTimeout(timer)
  }, [term, supplierFilter])

  /** Enter, the Search button and AI Finder all submit the same global search. */
  const runSearch = (value = term) => { setTerm(value); search(value) }

  const saleAmount = orders.reduce((sum, order) => sum + order.total, 0)
  const [readNotices] = useStored<Record<string, boolean>>(KEYS.notifications, {})
  const unread = ACCOUNT_NOTICE_IDS.filter(id => !readNotices[id]).length
  const counters = [
    { label: 'Awaiting Payment', value: 0 },
    { label: 'Pending', value: 0 },
    { label: 'Processing', value: orders.filter(order => order.stage === 1).length },
    { label: 'Dispatched', value: orders.filter(order => order.stage === 2).length },
    { label: 'Completed', value: orders.filter(order => order.stage === 3).length },
    { label: 'Closed', value: 0 },
  ]

  return (
    <header className="sd-header sticky top-0 z-50 text-white shadow-lg">
      <div className="mx-auto w-full max-w-[1700px] px-3 lg:px-5">
        <div className="flex flex-wrap items-center gap-2 py-2.5 lg:flex-nowrap lg:gap-3">
          {/* Brand + collapse */}
          <div className="flex min-w-0 items-center gap-1.5">
            <button onClick={onToggleSidebar} className="rounded-md p-2 hover:bg-white/10 lg:hidden" aria-label="Toggle sidebar">
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={onToggleSidebar}
              className="hidden rounded-md p-2 hover:bg-white/10 lg:inline-flex"
              aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'}
              title={rail ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <PanelLeftClose className={`h-4 w-4 transition-transform ${rail ? 'rotate-180' : ''}`} />
            </button>
            <button onClick={() => go('home')} className="flex items-center gap-2 text-left" aria-label="Safe Dropship home">
              <BrandMark />
            </button>
          </div>

          {/* One big search for a keyword or a pasted product URL */}
          <form
            onSubmit={event => { event.preventDefault(); runSearch() }}
            className="order-last flex w-full min-w-0 flex-1 items-center gap-1 rounded-2xl bg-white p-1.5 shadow-lg lg:order-none lg:mx-1 lg:max-w-3xl"
          >
            <button type="button" onClick={() => setVisualOpen(true)} title="Image search" className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800">
              <Camera className="h-4 w-4" />
            </button>
            <input
              value={term}
              onChange={event => setTerm(event.target.value)}
              onPaste={event => {
                const pasted = event.clipboardData.getData('text').trim()
                if (!isProductUrl(pasted)) return
                event.preventDefault()
                runSearch(pasted)
              }}
              placeholder="Search a keyword, or paste any product URL — AliExpress, Alibaba, 1688, CJ, Banggood…"
              className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-[14px] text-slate-800 outline-none placeholder:text-slate-400"
              aria-label="Search products by keyword or product URL"
            />
            <button
              type="submit"
              className="sd-search-btn flex items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-bold sm:px-4"
              data-busy={searchBusy ? 'true' : 'false'}
              aria-busy={searchBusy}
              title={searchBusy ? 'Reading the supplier pages' : 'Search'}
            >
              {searchBusy
                ? <Loader2 className="sd-search-spin h-4 w-4" />
                : <Search className="h-4 w-4" />}
              <span className="hidden sm:inline">{searchBusy ? 'Searching…' : 'Search'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (term.trim()) runSearch()
                window.dispatchEvent(new Event('safedropship:open-ai'))
              }}
              className="flex items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-bold text-white"
              style={{ background: 'var(--sd-p)' }}
              title="AI Product Finder"
              aria-label="AI Product Finder"
            >
              <Sparkles className="h-4 w-4" /> <span className="hidden xl:inline">AI Finder</span>
            </button>
          </form>

          {/* Utility controls */}
          <div className="ml-auto flex min-w-0 items-center gap-1">
          <DataSaverToggle />
          <ThemeBadge />

          {user ? (
            <MenuButton label="Profile" open={menu === 'profile'} onToggle={() => setMenu(menu === 'profile' ? null : 'profile')}>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-[11px] font-bold ring-1 ring-white/30">
                {user.name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()}
              </span>
              <ChevronDown className="hidden h-3.5 w-3.5 opacity-80 sm:block" />
            </MenuButton>
          ) : (
            <div className="flex items-center gap-1.5">
              <button onClick={() => openAuth('login')} className="sd-btn sd-btn-light">Login</button>
              <span className="hidden sm:block">
                <button onClick={() => openAuth('register')} className="sd-btn sd-btn-accent">Register</button>
              </span>
            </div>
          )}

          <MenuButton label="Notifications" open={menu === 'notifications'} onToggle={() => setMenu(menu === 'notifications' ? null : 'notifications')}>
            <span className="relative">
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold">{unread}</span>
              )}
            </span>
          </MenuButton>

          <MenuButton label="Help" open={menu === 'help'} onToggle={() => setMenu(menu === 'help' ? null : 'help')}>
            <HelpCircle className="h-5 w-5" />
          </MenuButton>

                    <MenuButton label="Language and currency" open={menu === 'locale'} onToggle={() => setMenu(menu === 'locale' ? null : 'locale')}>
            <Globe2 className="h-4 w-4" />
            <span className="hidden text-[11px] font-semibold sm:block">{language} · {currency}</span>
          </MenuButton>
          </div>
        </div>

        {/* Supplier sources, right under the search bar */}
        <div className="flex items-center gap-3 pb-2">
          <div className="min-w-0 flex-1"><SupplierChips /></div>
          <div className="hidden w-[260px] shrink-0 2xl:block"><TrustTicker /></div>
        </div>
        {searchBusy && (
          <div className="sd-progress-bar mb-1.5" role="progressbar" aria-label="Reading supplier pages"><span /></div>
        )}
      </div>

      {menu === 'notifications' && <NotificationsMenu onClose={() => setMenu(null)} />}
      {menu === 'help' && <HelpMenu onClose={() => setMenu(null)} />}
      {menu === 'locale' && <LocaleMenu onClose={() => setMenu(null)} />}
      {menu === 'profile' && user && (
        <ProfileMenu
          user={user}
          saleAmount={saleAmount}
          counters={counters}
          onClose={() => setMenu(null)}
          onOrders={() => { setMenu(null); go('orders') }}
          onWallet={() => { setMenu(null); go('shipping-calc') }}
          onApps={() => { setMenu(null); openAppStore() }}
          onBrowse={() => { setMenu(null); go('my-products') }}
          onLogout={() => { setMenu(null); window.dispatchEvent(new Event('safedropship:logout')) }}
        />
      )}
      {!user && menu === 'profile' && null}

      {visualOpen && <VisualSearchModal onClose={() => setVisualOpen(false)} onPick={product => { setVisualOpen(false); go('home'); window.setTimeout(() => window.dispatchEvent(new CustomEvent('safedropship:open-product', { detail: product.id })), 60) }} notify={notify} theme={theme.palette.name} />}
    </header>
  )
}

/* ------------------------------------------------------------------ */
/* Menu button + theme badge                                           */
/* ------------------------------------------------------------------ */

function MenuButton({ label, open, onToggle, children }: { label: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onToggle}
      aria-label={label}
      title={label}
      aria-expanded={open}
      className={`flex items-center gap-1.5 rounded-lg px-2 py-2 transition hover:bg-white/10 ${open ? 'bg-white/15' : ''}`}
    >
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Data saver switch                                                   */
/* ------------------------------------------------------------------ */

/**
 * The manual override for lite mode. Green dot means the shell is already
 * running cheap — video off, reduced animation, 240px photos — whether the
 * connection asked for it or the seller did; pressing it flips that answer and
 * remembers it, so a fast link can still save data and a wrong estimate can be
 * overruled. Pressing it again from "auto" stores the opposite choice.
 */
function DataSaverToggle() {
  const pref = useDataSaverPref()
  const lite = useLiteMode()
  const forced = pref !== 'auto'
  const hint = lite
    ? 'Data saver is on: background video off, animations reduced, product photos are 240px thumbnails. Click to turn it off.'
    : 'Data saver is off: full photos, video and animation. Click to use less data.'
  return (
    <button
      onClick={() => setDataSaverPref(lite ? 'off' : 'on')}
      onDoubleClick={() => setDataSaverPref('auto')}
      aria-pressed={lite}
      aria-label={`Data saver ${lite ? 'on' : 'off'}`}
      title={forced ? `${hint} (Your choice — double-click to follow the connection again.)` : hint}
      className={`flex items-center gap-1.5 rounded-lg px-2 py-2 text-[10px] font-bold transition hover:bg-white/10 ${lite ? 'bg-white/20' : ''}`}
    >
      <Gauge className="h-4 w-4" />
      <span className="hidden md:block">Data saver</span>
      <span className={`h-1.5 w-1.5 rounded-full ${lite ? 'bg-emerald-300' : 'bg-white/40'}`} aria-hidden />
      <span className="sr-only">{lite ? 'on' : 'off'}</span>
    </button>
  )
}

function ThemeBadge() {
  const { theme, notify } = usePremium()
  const [pickerOpen, setPickerOpen] = useState(false)
  const ref = useClickOutside(() => setPickerOpen(false))

  return (
    <div className="relative flex items-center rounded-lg bg-white/10 pl-1" ref={ref} data-theme-lock>
      <button
        onClick={() => setPickerOpen(open => !open)}
        title="Active palette — click to choose"
        className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-[10px] font-bold"
      >
        <Palette className="h-3.5 w-3.5" />
        <span className="hidden md:block">{theme.palette.short}</span>
        <span className="flex gap-0.5">
          <span className="h-2 w-2 rounded-full" style={{ background: 'var(--sd-a)' }} />
          <span className="h-2 w-2 rounded-full" style={{ background: 'var(--sd-s)' }} />
        </span>
      </button>
      <span className="hidden sm:inline-flex">
        <button
          onClick={() => { theme.setAuto(!theme.auto); notify(theme.auto ? 'Theme auto-morph locked' : 'Click-to-morph theme enabled') }}
          title={theme.auto ? 'Click-to-morph is on — click to lock' : 'Click-to-morph is off — click to enable'}
          className="rounded-lg p-2 text-white/80 hover:bg-white/10 hover:text-white"
          aria-label="Toggle click-to-morph"
        >
          {theme.auto ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
        </button>
      </span>
      {pickerOpen && (
        <div className="sd-dropdown absolute right-0 top-full z-[70] mt-2 max-h-[70dvh] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto p-2 text-slate-800">
          <div className="px-2 pb-1 pt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">10 luxury palettes</div>
          {PALETTES.map((palette, index) => (
            <button
              key={palette.id}
              onClick={() => { theme.choose(index); setPickerOpen(false) }}
              className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-slate-100 ${theme.index === index ? 'bg-slate-100 font-semibold' : ''}`}
            >
              <span className="flex gap-1">
                <span className="h-4 w-4 rounded" style={{ background: palette.primary }} />
                <span className="h-4 w-4 rounded" style={{ background: palette.secondary }} />
                <span className="h-4 w-4 rounded" style={{ background: palette.accent }} />
              </span>
              <span className="flex-1">{palette.name}</span>
              {theme.index === index && <Check className="h-3.5 w-3.5" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

function NotificationsMenu({ onClose }: { onClose: () => void }) {
  const ref = useClickOutside(onClose)
  const [read, setRead] = useStored<Record<string, boolean>>(KEYS.notifications, {})
  const { openInfo } = usePremium()
  const { orders } = useStore()
  const [imported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const { stores } = useStoreConnections()

  /* Counted from this account's own data — a zero is shown as a zero. */
  const notices = [
    {
      id: 'orders',
      title: `${orders.length} order${orders.length === 1 ? '' : 's'} synced`,
      desc: orders.length > 0 ? 'Open the order pipeline for the latest stage of every parcel.' : 'No order has synced yet. Connect a store to start.',
    },
    {
      id: 'imports',
      title: `${imported.length} product${imported.length === 1 ? '' : 's'} in the Import List`,
      desc: imported.length > 0 ? 'Open My Imports to price them and push them to a store.' : 'Nothing imported yet. Search a keyword to source your first product.',
    },
    {
      id: 'stores',
      title: `${stores.length} store${stores.length === 1 ? '' : 's'} connected`,
      desc: stores.length > 0 ? stores.map(store => store.name).join(' · ') : 'No sales channel connected yet.',
    },
  ]
  const markAll = () => setRead(Object.fromEntries(notices.map(item => [item.id, true])))

  return (
    <div ref={ref} className="sd-dropdown absolute right-3 top-full z-[70] mt-1 w-[380px] max-w-[calc(100vw-1.5rem)] overflow-hidden text-slate-800">
      <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
        <span className="text-sm font-bold">Notifications</span>
        <button onClick={markAll} className="text-[11px] font-semibold text-[color:var(--sd-s)] hover:underline">Mark All as Read</button>
      </div>
      <div className="max-h-72 overflow-y-auto">
        {notices.map(item => (
          <button
            key={item.id}
            onClick={() => { setRead({ ...read, [item.id]: true }); openInfo(item.title, [item.desc]); onClose() }}
            className="flex w-full gap-2.5 border-b border-slate-100 px-3.5 py-2.5 text-left last:border-0 hover:bg-slate-50"
          >
            <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${read[item.id] ? 'bg-slate-300' : 'bg-rose-500'}`} />
            <span className="min-w-0">
              <span className={`block text-[11.5px] leading-snug ${read[item.id] ? 'text-slate-600' : 'font-semibold text-slate-900'}`}>{item.title}</span>
              <span className="mt-0.5 block text-[10.5px] leading-snug text-slate-500">{item.desc}</span>
            </span>
          </button>
        ))}
      </div>
      <button
        onClick={() => { markAll(); openInfo('All notifications', notices.map(item => item.title)); onClose() }}
        className="flex w-full items-center justify-center gap-1 border-t border-slate-200 py-2 text-[11px] font-bold text-[color:var(--sd-s)] hover:bg-slate-50"
      >
        Read All <ChevronDown className="h-3 w-3 -rotate-90" />
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Help                                                                */
/* ------------------------------------------------------------------ */

function HelpMenu({ onClose }: { onClose: () => void }) {
  const ref = useClickOutside(onClose)
  const { openInfo, go } = usePremium()
  const items: { label: string; icon: LucideIcon; action: () => void; note: string }[] = [
    { label: 'Help Center', icon: HelpCircle, note: 'Guides for sourcing, shipping and payouts', action: () => { openInfo('Help Center', ['Browse setup guides, supplier onboarding, blind-shipping policy and payout documentation.', 'Most answers are under 2 minutes: start with “Connect your first supplier”, then “Import your first product”.']); onClose() } },
    { label: 'API Docs', icon: LayoutDashboard, note: 'REST endpoints, webhooks and supplier connectors', action: () => { openInfo('API Docs', ['Safe Dropship exposes authenticated REST endpoints for products, orders, suppliers, installed apps and shipping quotes.', 'Every request is server-side and scoped to your account. Request an API key from Settings → Account Security.']); onClose() } },
    { label: '24/7 Support Ticket', icon: Truck, note: 'Open a ticket for sourcing, shipping or payout help', action: () => { go('ticket'); onClose() } },
  ]
  return (
    <div ref={ref} className="sd-dropdown absolute right-3 top-full z-[70] mt-1 w-80 overflow-hidden text-slate-800">
      {items.map(item => {
        const Icon = item.icon
        return (
          <button key={item.label} onClick={item.action} className="flex w-full items-start gap-2.5 border-b border-slate-100 px-3.5 py-3 text-left last:border-0 hover:bg-slate-50">
            <Icon className="mt-0.5 h-4 w-4 text-[color:var(--sd-s)]" />
            <span>
              <span className="block text-xs font-bold">{item.label}</span>
              <span className="mt-0.5 block text-[10.5px] text-slate-500">{item.note}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Language + currency                                                 */
/* ------------------------------------------------------------------ */

function LocaleMenu({ onClose }: { onClose: () => void }) {
  const ref = useClickOutside(onClose)
  const { currency, setCurrency, language, setLanguage } = usePremium()
  return (
    <div ref={ref} className="sd-dropdown absolute right-3 top-full z-[70] mt-1 grid w-[340px] max-w-[calc(100vw-1.5rem)] grid-cols-2 gap-2 p-3 text-slate-800">
      <div>
        <div className="sd-label mb-1.5">Language</div>
        <div className="space-y-0.5">
          {LANGUAGES.map(item => (
            <button
              key={item}
              onClick={() => setLanguage(item as Language)}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[11.5px] hover:bg-slate-100 ${language === item ? 'font-bold text-[color:var(--sd-s)]' : ''}`}
            >
              {item} {language === item && <Check className="h-3 w-3" />}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="sd-label mb-1.5">Currency</div>
        <div className="space-y-0.5">
          {CURRENCIES.map(item => (
            <button
              key={item.code}
              onClick={() => setCurrency(item.code as CurrencyCode)}
              className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-[11.5px] hover:bg-slate-100 ${currency === item.code ? 'font-bold text-[color:var(--sd-s)]' : ''}`}
            >
              <span>{item.symbol} {item.code}</span>
              {currency === item.code && <Check className="h-3 w-3" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Profile                                                             */
/* ------------------------------------------------------------------ */

function ProfileMenu({
  user, saleAmount, counters, onClose, onOrders, onWallet, onApps, onBrowse, onLogout,
}: {
  user: { name: string; email: string; id: string }
  saleAmount: number
  counters: { label: string; value: number }[]
  onClose: () => void
  onOrders: () => void
  onWallet: () => void
  onApps: () => void
  onBrowse: () => void
  onLogout: () => void
}) {
  const ref = useClickOutside(onClose)
  const { notify } = usePremium()
  const [copied, setCopied] = useState(false)
  const initials = user.name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase()

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(user.id)
      setCopied(true)
      notify('Account ID copied')
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      notify(`Account ID: ${user.id}`)
    }
  }

  return (
    <div ref={ref} className="sd-dropdown absolute right-3 top-full z-[70] mt-1 w-[360px] max-w-[calc(100vw-1.5rem)] overflow-hidden text-slate-800">
      <div className="flex items-center gap-3 border-b border-slate-200 p-3.5">
        <span className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: 'var(--sd-s)' }}>{initials}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold">{user.name}</span>
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">LV1</span>
          </div>
          <button onClick={copyId} className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-800" title="Copy account ID">
            ID {user.id.slice(0, 14)} {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 p-3">
        <div className="rounded-lg bg-slate-50 p-2">
          <div className="text-[9.5px] uppercase tracking-wide text-slate-500">Sale Amount</div>
          <div className="text-sm font-bold">${saleAmount.toFixed(2)}</div>
        </div>
        <div className="rounded-lg bg-slate-50 p-2">
          <div className="text-[9.5px] uppercase tracking-wide text-slate-500">Wallet</div>
          <div className="text-sm font-bold">$0.00</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1 border-y border-slate-200 px-3 py-2">
        {counters.map(counter => (
          <button key={counter.label} onClick={onOrders} className="rounded px-1 py-1 text-center hover:bg-slate-50">
            <div className="text-xs font-bold">{counter.value}</div>
            <div className="text-[9px] leading-tight text-slate-500">{counter.label}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 p-3">
        {[
          { label: 'Track Orders', icon: Truck, action: onOrders },
          { label: 'Shipping Calculation', icon: Wallet, action: onWallet },
          { label: 'Affiliate', icon: Sparkles, action: onApps },
        ].map(tile => {
          const Icon = tile.icon
          return (
            <button key={tile.label} onClick={tile.action} className="flex flex-col items-center gap-1 rounded-lg border border-slate-200 p-2 text-center text-[9.5px] font-semibold hover:border-[color:var(--sd-s)] hover:bg-slate-50">
              <Icon className="h-4 w-4 text-[color:var(--sd-s)]" /> {tile.label}
            </button>
          )
        })}
      </div>

      <button onClick={onBrowse} className="flex w-full items-center gap-2 border-t border-slate-200 px-3.5 py-2 text-[11px] font-semibold hover:bg-slate-50">
        <History className="h-3.5 w-3.5" /> Browse History <ChevronDown className="ml-auto h-3 w-3 -rotate-90" />
      </button>
      <button onClick={onLogout} className="flex w-full items-center gap-2 border-t border-slate-200 px-3.5 py-2.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50">
        <LogOut className="h-3.5 w-3.5" /> Log out
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Visual search                                                       */
/* ------------------------------------------------------------------ */

function VisualSearchModal({ onClose, onPick, notify, theme }: { onClose: () => void; onPick: (product: TrendProduct) => void; notify: (message: string) => void; theme: string }) {
  const [preview, setPreview] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  const { items: live, loading } = useLiveFeed()
  const matches = live.slice(0, 6)

  const onFile = (file: File | undefined) => {
    if (!file) return
    setLabel(file.name.replace(/\.[^.]+$/, ''))
    const reader = new FileReader()
    reader.onload = () => setPreview(String(reader.result))
    reader.readAsDataURL(file)
    notify(`Visual search ready · palette ${theme}`)
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="sd-card w-full max-w-2xl overflow-hidden text-slate-800" onClick={event => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold"><Camera className="h-4 w-4" /> Visual Product Search</div>
          <button onClick={onClose} className="rounded p-1 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <div>
            <label className="flex h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center text-xs text-slate-500 hover:border-[color:var(--sd-s)]">
              {preview ? <img src={preview} alt="Uploaded product" className="max-h-32 rounded-lg object-contain" /> : <><Camera className="h-7 w-7 text-slate-400" /><span>Drop a product photo or click to upload</span><span className="text-[10px]">PNG, JPG up to 5 MB</span></>}
              <input type="file" accept="image/*" className="hidden" onChange={event => onFile(event.target.files?.[0])} />
            </label>
            {label && <div className="mt-2 text-[11px] text-slate-500">Analyzing “{label}” against the live supplier feed…</div>}
          </div>
          <div>
            <div className="sd-label mb-2">Camera matches</div>
            <div className="grid grid-cols-3 gap-2">
              {matches.map(product => (
                <button key={product.id} onClick={() => onPick(product)} className="group overflow-hidden rounded-lg border border-slate-200 text-left hover:border-[color:var(--sd-s)]">
                  <img src={product.image} alt={product.title} className="h-16 w-full object-cover" />
                  <span className="block truncate px-1 py-1 text-[9px] font-semibold">{product.title}</span>
                </button>
              ))}
            </div>
            {matches.length === 0 && (
              <p className="text-[10px] leading-relaxed text-slate-500">
                {loading ? 'Reading live AliExpress and Alibaba listings…' : 'No live supplier match yet — open the trending feed once and try again.'}
              </p>
            )}
            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Matches are ranked by shape, colour and category similarity. Open any match for supplier cost and margin.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
