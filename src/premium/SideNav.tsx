import { useState } from 'react'
import {
  AlertTriangle, Boxes, Calculator, ChevronDown, ClipboardList, CreditCard, Crown,
  GraduationCap, Handshake, Heart, History, LayoutDashboard, Layers, ListChecks, Package,
  PackageCheck, Paintbrush, Plus, Plug, Rocket, Scale, Search, Settings as Cog, Shield,
  ShoppingBag, ShoppingCart, Store, Tag, Ticket, Truck, Users, Video, Wallet, Warehouse,
  type LucideIcon,
} from 'lucide-react'
import { usePremium } from './context'
import { useInstalled, appById } from './appStore'
import { useStore } from '../data/useStore'
import { SUPPLIER_SOURCES as SUPPLIER_ROWS, SUPPLIER_FILTER_KEY, supplierCounts as countBySupplier } from './suppliers'
import { KEYS, setStored, useStored, type ImportedProduct } from './store'

/**
 * The six workspaces a seller moves between all day: search, stage, publish,
 * fulfil and configure. Everything else sits under "More tools" below them.
 */
const primaryNav: { id: string; label: string; icon: LucideIcon; match: string[] }[] = [
  { id: 'home', label: 'Dashboard', icon: LayoutDashboard, match: ['home'] },
  { id: 'search', label: 'Product Sourcing', icon: Search, match: ['search', 'products', 'brands', 'sourcing'] },
  { id: 'import-list', label: 'My Imports', icon: ClipboardList, match: ['import-list'] },
  { id: 'stores', label: 'My Stores', icon: Store, match: ['stores'] },
  {
    id: 'open-orders', label: 'Orders', icon: ShoppingBag,
    match: [
      'open-orders', 'orders', 'store-orders', 'sample-orders', 'wholesale-orders', 'inventory-orders',
      'fulfillment-status', 'warehouse-videos', 'undelivered', 'disputes', 'tracking',
    ],
  },
  { id: 'settings', label: 'Settings', icon: Cog, match: ['settings'] },
]

export type NavChild = { id: string; label: string; icon?: LucideIcon; children?: NavChild[] }
export type NavNode = NavChild & { icon: LucideIcon; children?: NavChild[]; action?: 'appstore'; badge?: number }

const additional: NavChild[] = [
  { id: 'store-products', label: 'Store Products', icon: Store },
  { id: 'inventory', label: 'My Inventory', icon: Warehouse },
  { id: 'packaging', label: 'Packaging', icon: Boxes },
  { id: 'customization', label: 'Customization', icon: Paintbrush },
]

const orderChildren: NavChild[] = [
  { id: 'store-orders', label: 'Store Orders', icon: ShoppingBag },
  { id: 'sample-orders', label: 'Sample Orders', icon: Package },
  { id: 'wholesale-orders', label: 'Wholesale Orders', icon: Boxes },
  { id: 'inventory-orders', label: 'Inventory Orders', icon: ClipboardList },
  {
    id: 'fulfillment', label: 'Order Fulfillment', icon: PackageCheck,
    children: [
      { id: 'fulfillment-status', label: 'Fulfillment Status', icon: ListChecks },
      { id: 'warehouse-videos', label: 'Warehouse Operation Video List', icon: Video },
    ],
  },
  { id: 'undelivered', label: 'Undelivered Orders', icon: AlertTriangle },
  { id: 'disputes', label: 'Disputes', icon: Scale },
]

const groups: { id: string; label: string; icon: LucideIcon; children: NavChild[] }[] = [
  {
    id: 'my-products', label: 'My Products', icon: Package, children: [
      { id: 'favorites', label: 'Favorite Products', icon: Heart },
      ...additional,
    ],
  },
  { id: 'open-orders', label: 'Open Orders', icon: Truck, children: orderChildren },
  { id: 'tracking', label: 'Tracking', icon: Truck, children: [] },
  { id: 'cart', label: 'Cart', icon: ShoppingCart, children: [] },
  {
    id: 'source', label: 'Source', icon: Boxes, children: [
      { id: 'products', label: 'Products', icon: Search },
      { id: 'brands', label: 'Brands', icon: Tag },
      { id: 'sourcing', label: 'Sourcing', icon: Layers },
      { id: 'stores', label: 'Stores', icon: Store },
    ],
  },
  {
    id: 'community', label: 'Community', icon: Users, children: [
      { id: 'agents', label: 'Agents', icon: Handshake },
      { id: 'mentors', label: 'Mentors', icon: GraduationCap },
      { id: 'elites', label: 'Elites', icon: Rocket },
    ],
  },
  {
    id: 'services', label: 'Services', icon: CreditCard, children: [
      { id: 'subscribe-service', label: 'Subscribe Service', icon: Plus },
      { id: '3pl', label: '3PL Fulfillment', icon: Truck },
    ],
  },
  {
    id: 'apps', label: 'Apps', icon: Plug, children: [],
  },
  {
    id: 'my-sd', label: 'My Safe Dropship', icon: Shield, children: [
      { id: 'settings', label: 'Settings', icon: Cog },
      { id: 'wallet', label: 'Wallet', icon: Wallet },
      { id: 'ticket', label: 'Ticket', icon: Ticket },
      { id: 'prime', label: 'Safe Dropship Prime', icon: Crown },
      { id: 'shipping-calc', label: 'Shipping Calculation', icon: Calculator },
      { id: 'activity', label: 'Recent Activity', icon: History },
    ],
  },
]

export default function SideNav({ rail, mobileOpen, onCloseMobile }: { rail: boolean; mobileOpen: boolean; onCloseMobile: () => void }) {
  const { view, go, openAppStore } = usePremium()
  const { installed, count } = useInstalled()
  const { orders } = useStore()
  const supplierCounts: Record<string, number> = countBySupplier(orders)
  const [imported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [open, setOpen] = useState<Record<string, boolean>>({})

  const toggle = (id: string) => setOpen(current => ({ ...current, [id]: !current[id] }))

  const select = (id: string) => {
    go(id)
    onCloseMobile()
  }

  return (
    <>
      {mobileOpen && <button className="fixed inset-0 z-[55] bg-slate-950/50 lg:hidden" aria-label="Close sidebar" onClick={onCloseMobile} />}
      <aside
        className={`sd-sidebar ${mobileOpen ? 'fixed inset-y-0 left-0 z-[60] flex' : 'hidden'} h-full max-w-[85vw] shrink-0 flex-col overflow-hidden border-r border-white/10 text-white lg:flex ${rail ? 'w-[76px]' : 'w-[258px]'}`}
        style={{ paddingTop: mobileOpen ? 0 : undefined }}
      >
        {mobileOpen && (
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 lg:hidden">
            <span className="text-sm font-bold">Navigation</span>
            <button onClick={onCloseMobile} className="rounded p-1 hover:bg-white/10">✕</button>
          </div>
        )}

        <nav className="sd-rail-scroll flex-1 space-y-0.5 overflow-y-auto px-2 py-3">
          {primaryNav.map(item => {
            const Icon = item.icon
            const active = item.match.includes(view)
            return (
              <button
                key={item.id}
                onClick={() => select(item.id)}
                className={`sd-nav ${active ? 'sd-nav-active' : ''} ${rail ? 'justify-center' : ''}`}
                title={item.label}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!rail && (
                  <>
                    <span className="flex-1">{item.label}</span>
                    {item.id === 'import-list' && imported.length > 0 && (
                      <span className="rounded-full bg-white/20 px-1.5 text-[9px] font-bold">{imported.length}</span>
                    )}
                  </>
                )}
              </button>
            )
          })}

          {!rail && <div className="px-2 pb-1 pt-3 text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">More tools</div>}
          {rail && <div className="mx-2 my-1.5 border-t border-white/10" />}

          {groups.map(group => {
            const GroupIcon = group.icon
            const isOpen = open[group.id] ?? false
            const groupActive = group.children.some(child => child.id === view || child.children?.some(nested => nested.id === view)) || (group.id === 'apps' && view.startsWith('app:')) || (group.id === 'open-orders' && view === 'open-orders')
            const badgeCount = group.id === 'apps' ? count : undefined

            if (group.id === 'cart' || group.id === 'tracking') {
              const PlainIcon = group.icon
              return (
                <button key={group.id} onClick={() => select(group.id)} className={`sd-nav ${view === group.id ? 'sd-nav-active' : ''} ${rail ? 'justify-center' : ''}`} title={group.label}>
                  <PlainIcon className="h-4 w-4 shrink-0" />
                  {!rail && <span>{group.label}</span>}
                </button>
              )
            }

            if (group.id === 'apps') {
              return (
                <div key={group.id} className="pt-1">
                  {!rail && <div className="px-2 pb-1 pt-1 text-[9px] font-bold uppercase tracking-[0.18em] text-white/35">Apps</div>}
                  <button onClick={() => select('install-app')} className={`sd-nav ${rail ? 'justify-center' : ''}`} title="Install App">
                    <Plug className="h-4 w-4 shrink-0" />
                    {!rail && <><span className="flex-1">Install App</span><Plus className="h-3.5 w-3.5" /></>}
                  </button>
                  <div className={rail ? 'my-1 border-t border-white/10' : 'mt-0.5 space-y-0.5 border-l border-white/10 pl-2 ml-3'}>
                    {installed.map(appId => {
                      const app = appById(appId)
                      if (!app) return null
                      return (
                        <button
                          key={appId}
                          onClick={() => {
                            go(`app:${appId}`)
                            onCloseMobile()
                          }}
                          className={`sd-nav ${rail ? 'justify-center !px-1' : '!px-1.5 !py-1'} ${view === `app:${appId}` ? 'sd-nav-active' : ''}`}
                          title={`${app.name} (1)`}
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-[9px] font-bold text-white" style={{ background: app.color }}>{app.initial}</span>
                          {!rail && (
                            <>
                              <span className="flex-1 truncate text-[11.5px]">{app.name}</span>
                              <span className="rounded-full bg-white/15 px-1.5 text-[9px] font-bold">1</span>
                            </>
                          )}
                        </button>
                      )
                    })}
                    {installed.length === 0 && !rail && <div className="px-2 py-1 text-[10px] leading-snug text-white/40">No platforms yet. Install an app to see it here.</div>}
                  </div>
                </div>
              )
            }

            return (
              <div key={group.id} className="pt-1">
                {rail ? (
                  <div className="mx-2 my-1.5 border-t border-white/10" />
                ) : (
                  <button
                    onClick={() => toggle(group.id)}
                    className={`flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[9px] font-bold uppercase tracking-[0.16em] transition ${groupActive ? 'text-white/90' : 'text-white/40 hover:text-white/70'}`}
                  >
                    <GroupIcon className="h-3 w-3" />
                    <span className="flex-1 text-left">{group.label}</span>
                    {badgeCount ? <span className="rounded-full bg-white/15 px-1.5 text-[9px]">{badgeCount}</span> : null}
                    <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                  </button>
                )}
                {(isOpen || rail) && (
                  <div className={rail ? '' : 'ml-2 space-y-0.5 border-l border-white/10 pl-2'}>
                    {group.id === 'my-products' && !rail && (
                      <button onClick={() => select('my-products')} className={`sd-nav ${view === 'my-products' ? 'sd-nav-active' : ''}`}>
                        <Package className="h-4 w-4 shrink-0" /> My Products
                      </button>
                    )}
                    {group.id === 'open-orders' && !rail && (
                      <div className="mb-1 space-y-0.5 rounded-lg bg-white/5 p-1">
                        {SUPPLIER_ROWS.map(name => (
                          <button
                            key={name}
                            onClick={() => {
                              setStored(SUPPLIER_FILTER_KEY, name)
                              select('open-orders')
                            }}
                            className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] text-white/80 hover:bg-white/10 hover:text-white"
                          >
                            <span className="flex-1 truncate">{name}</span>
                            <span className={`rounded-full px-1.5 text-[9px] font-bold ${supplierCounts[name] > 0 ? 'bg-rose-500/80 text-white' : 'bg-white/15 text-white/70'}`}>{supplierCounts[name]}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {group.children.map(child => {
                      const ChildIcon = child.icon ?? Package
                      const active = view === child.id || child.children?.some(nested => nested.id === view)
                      return (
                        <div key={child.id}>
                          <button
                            onClick={() => (child.children ? toggle(child.id) : select(child.id))}
                            className={`sd-nav ${active ? 'sd-nav-active' : ''} ${rail ? 'justify-center' : ''}`}
                            title={child.label}
                          >
                            <ChildIcon className="h-4 w-4 shrink-0" />
                            {!rail && <><span className="flex-1 truncate">{child.label}</span>{child.children && <ChevronDown className={`h-3 w-3 transition-transform ${open[child.id] ? '' : '-rotate-90'}`} />}</>}
                          </button>
                          {child.children && (open[child.id] || rail) && (
                            <div className={rail ? '' : 'ml-3 space-y-0.5 border-l border-white/10 pl-2'}>
                              {child.children.map(nested => {
                                const NestedIcon = nested.icon ?? Package
                                return (
                                  <button
                                    key={nested.id}
                                    onClick={() => select(nested.id)}
                                    className={`sd-nav ${view === nested.id ? 'sd-nav-active' : ''} ${rail ? 'justify-center' : '!py-1'}`}
                                    title={nested.label}
                                  >
                                    <NestedIcon className="h-3.5 w-3.5 shrink-0" />
                                    {!rail && <span className="truncate text-[11.5px]">{nested.label}</span>}
                                  </button>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}

          {!rail && (
            <div className="mt-2 px-1">
              <button onClick={() => openAppStore()} className="sd-nav border border-dashed border-white/20 text-white/90 hover:border-white/40">
                <Plus className="h-4 w-4" /> Install App
              </button>
            </div>
          )}
        </nav>

        {!rail && (
          <div className="border-t border-white/10 p-3">
            <div className="rounded-xl bg-white/10 p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-bold"><Shield className="h-3.5 w-3.5 text-emerald-300" /> Zero Account Risk</div>
              <p className="mt-0.5 text-[10px] leading-snug text-white/60">Blind-shipping enforced on every supplier order.</p>
              <button onClick={() => select('prime')} className="mt-2 w-full rounded-md bg-white/15 py-1.5 text-[10px] font-bold hover:bg-white/25">Explore Prime</button>
            </div>
          </div>
        )}
      </aside>
    </>
  )
}
