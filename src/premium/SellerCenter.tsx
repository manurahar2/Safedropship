import { useState } from 'react'
import {
  Boxes, ChevronRight, CreditCard, DollarSign, FileText, Info, Layers, MapPin,
  Package, Percent, Plus, Settings2, ShoppingBag, Store, Trash2, Truck, Users, X,
} from 'lucide-react'
import { usePremium } from './context'
import PricingSettingsPanel from './PricingSettingsPanel'
import { KEYS, useStored, type ImportedProduct } from './store'
import { STORE_PLATFORMS, useStoreConnections } from './storeConnections'

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

const TABS = [
  { id: 'general', label: 'General Setting', icon: Settings2 },
  { id: 'plan', label: 'Plan', icon: CreditCard },
  { id: 'billing', label: 'Billing', icon: FileText },
  { id: 'applications', label: 'Application Management', icon: Store },
  { id: 'products', label: 'Product Settings', icon: Package },
  { id: 'pricing', label: 'Pricing Settings', icon: Percent },
  { id: 'mapping', label: 'Automated Mapping', icon: Layers },
  { id: 'orders', label: 'Order Settings', icon: ShoppingBag },
  { id: 'shipping', label: 'Shipping Settings', icon: Truck },
  { id: 'fulfillment', label: 'Fulfillment Settings', icon: Boxes },
] as const
type TabId = typeof TABS[number]['id']

const SUPPLIER_TABS = ['AliExpress', '1688 Dropshipping', 'Temu', 'Alibaba', 'CJ Dropshipping'] as const
const MULTILINGUAL = ['English', 'Français', 'Português', 'Deutsch', 'Italiano', 'Español']

function Card({ title, desc, children, action }: { title: string; desc?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="sd-card p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-slate-900">{title}</div>
          {desc && <p className="mt-0.5 max-w-2xl text-[10.5px] leading-relaxed text-slate-500">{desc}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button onClick={onChange} role="switch" aria-checked={on} aria-label={label} className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? '' : 'bg-slate-300'}`} style={on ? { background: 'var(--sd-s)' } : undefined}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  )
}

function Check({ label, on, onChange }: { label: string; on: boolean; onChange: () => void }) {
  return (
    <label className="flex items-center gap-1.5 text-[11px] text-slate-700">
      <input type="checkbox" checked={on} onChange={onChange} className="accent-[color:var(--sd-s)]" /> {label}
    </label>
  )
}

function Radio({ name, label, checked, onChange }: { name: string; label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex items-start gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-[11px] text-slate-700 hover:bg-slate-50">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-0.5 accent-[color:var(--sd-s)]" /> {label}
    </label>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[96] flex items-center justify-center bg-slate-950/65 p-3" onClick={onClose}>
      <div className="sd-card max-h-[92dvh] w-full max-w-lg overflow-y-auto p-4" onClick={event => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-bold text-slate-900">{title}</div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

const input = 'sd-input'

type StaffRow = { id: string; email: string; role: string }
type MapRow = { id: string; storeValue: string; supplierValue: string }
type ShipRow = { id: string; country: string; method: string; days: string; cost: string }
type SupplierAccount = { id: string; name: string; account: string }

/* ------------------------------------------------------------------ */
/* Seller Control Center                                               */
/* ------------------------------------------------------------------ */

export default function SellerCenter() {
  const { notify } = usePremium()
  const { stores, markSynced } = useStoreConnections()
  const [tab, setTab] = useState<TabId>('general')
  const [settings, setSettings] = useStored<Record<string, unknown>>(KEYS.settings, {})
  const [modal, setModal] = useState<null | 'staff-plan' | 'affiliate-join' | 'affiliate-dashboard' | 'business' | 'add-store' | 'add-supplier' | 'change-plan'>(null)

  const value = <T,>(key: string, fallback: T): T => (settings[key] as T) ?? fallback
  const set = (key: string, next: unknown) => setSettings({ ...settings, [key]: next })
  const toggle = (key: string, fallback = true) => set(key, !value(key, fallback))
  const flash = (message: string) => notify(message)

  const [staff, setStaff] = useStored<StaffRow[]>(KEYS.settings + '.staff', [])
  const [staffDraft, setStaffDraft] = useState({ email: '', role: 'Staff' })
  const [supplierAccounts, setSupplierAccounts] = useStored<SupplierAccount[]>(KEYS.settings + '.supplierAccounts', [])
  const [supplierDraft, setSupplierDraft] = useState({ name: 'AliExpress', account: '' })
  const [mapRows, setMapRows] = useStored<MapRow[]>(KEYS.settings + '.mapping', [])
  const [imported, setImported] = useStored<ImportedProduct[]>(KEYS.imported, [])
  const [, setPushed] = useStored<string[]>(KEYS.imported + '.pushed', [])
  const [productRules, setProductRules] = useStored<{ id: string; product: string; rule: string }[]>(KEYS.settings + '.productRules', [])
  const [shipRows, setShipRows] = useStored<ShipRow[]>(KEYS.settings + '.shippingRows', [])
  const [phoneRows, setPhoneRows] = useStored<{ id: string; country: string; phone: string }[]>(KEYS.settings + '.phoneRows', [])
  const [orderSupplier, setOrderSupplier] = useState<typeof SUPPLIER_TABS[number]>('AliExpress')
  const [shipSupplier, setShipSupplier] = useState<typeof SUPPLIER_TABS[number]>('AliExpress')
  const [plan, setPlan] = useStored<string>(KEYS.settings + '.currentPlan', 'Basic')
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly')
  const [paymentOption, setPaymentOption] = useState<'card' | 'paypal'>('card')
  const [business, setBusiness] = useStored<Record<string, string>>(KEYS.settings + '.business', {})
  const [businessDraft, setBusinessDraft] = useState<Record<string, string>>({})

  const referralLink = `https://safedropship.com/?ref=${String(value('affiliate-channel', 'partner')).toLowerCase().replace(/\s+/g, '-') || 'partner'}`
  const activeSuppliers = SUPPLIER_TABS.map(name => ({ name, connected: supplierAccounts.some(item => item.name === name) }))
  const productsLimit = 3000
  const productsUsed = 0

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-extrabold text-slate-900">Seller Control Center</h1>
        <p className="text-[11.5px] text-slate-500">Dropshipping automation for products, pricing, orders, shipping and fulfilment — all in one hub.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[214px_1fr]">
        <nav className="sd-card h-fit overflow-hidden p-1.5">
          {TABS.map(item => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold ${tab === item.id ? 'text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                style={tab === item.id ? { background: 'var(--sd-s)' } : undefined}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1">{item.label}</span>
                <ChevronRight className="h-3 w-3 opacity-60" />
              </button>
            )
          })}
        </nav>

        <div className="min-w-0 space-y-3">
          {/* 1. GENERAL ------------------------------------------------- */}
          {tab === 'general' && (
            <>
              <Card title="Notifications" desc="Choose what Safe Dropship tells you about your store and supplier catalogue.">
                <div className="space-y-2">
                  {[
                    ['notifyInventory', 'Inventory changes'],
                    ['notifyPrice', 'Price changes'],
                    ['notifySku', 'SKU changes'],
                    ['notifyCancelled', 'Cancelled order'],
                    ['notifyAi', 'AI recommendation'],
                  ].map(([key, label]) => (
                    <div key={key} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                      <span className="text-[11px] font-semibold text-slate-700">{label}</span>
                      <Switch on={value(key, true)} label={label} onChange={() => { toggle(key); flash(`${label} notifications updated`) }} />
                    </div>
                  ))}
                  <div className="rounded-lg border border-slate-200 px-3 py-2.5">
                    <div className="text-[11px] font-semibold text-slate-700">Price change threshold</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3">
                      <Check label="Increase" on={value('priceIncrease', true)} onChange={() => toggle('priceIncrease')} />
                      <Check label="Decrease" on={value('priceDecrease', true)} onChange={() => toggle('priceDecrease')} />
                      <label className="flex items-center gap-1 text-[11px] text-slate-600">
                        Alert when change exceeds
                        <input value={value('priceThreshold', '10')} onChange={event => set('priceThreshold', event.target.value)} className={`${input} !w-20 !py-1`} /> %
                      </label>
                      <Check label="Any changes" on={value('priceAny', false)} onChange={() => toggle('priceAny', false)} />
                    </div>
                  </div>
                </div>
              </Card>

              <Card title="Add Staff Account" desc="Invite teammates to manage sourcing, orders and storefronts.">
                <div className="flex flex-wrap gap-2">
                  <input value={staffDraft.email} onChange={event => setStaffDraft({ ...staffDraft, email: event.target.value })} placeholder="teammate@brand.com" className={`${input} flex-1`} />
                  <select value={staffDraft.role} onChange={event => setStaffDraft({ ...staffDraft, role: event.target.value })} className={`${input} !w-32`}>
                    {['Admin', 'Staff'].map(option => <option key={option}>{option}</option>)}
                  </select>
                  <button
                    onClick={() => { setModal('staff-plan') }}
                    className="sd-btn sd-btn-primary !px-3 text-white" style={{ background: 'var(--sd-s)' }} aria-label="Add staff account"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 space-y-1.5">
                  {staff.map(row => (
                    <div key={row.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px]">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      <span className="flex-1 truncate font-semibold text-slate-800">{row.email}</span>
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">{row.role}</span>
                      <button onClick={() => { setStaff(current => current.filter(item => item.id !== row.id)); flash('Staff account removed') }} className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${row.email}`}><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                  {staff.length === 0 && <div className="text-[10.5px] text-slate-500">No staff accounts yet. Adding staff requires an Advanced plan or higher.</div>}
                </div>
              </Card>

              <Card title="Safe Dropship Affiliate" desc="Earn commission for every seller you refer. Zero joining fee, paid through PayPal.">
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => setModal('affiliate-dashboard')} className="sd-btn sd-btn-ghost !text-[10.5px]">Go To Dashboard</button>
                  <button onClick={() => setModal('affiliate-join')} className="sd-btn sd-btn-primary !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}>Join Safe Dropship Affiliate Program</button>
                </div>
              </Card>
            </>
          )}

          {/* 2. PLAN ---------------------------------------------------- */}
          {tab === 'plan' && (
            <>
              <Card title="Current Plan" action={<button onClick={() => setModal('change-plan')} className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}>Change Plan</button>}>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { label: 'Plan', value: plan },
                    { label: 'Billing', value: value('billingCycle', 'Monthly') },
                    { label: 'Stores', value: `${value('activeStores', 1)} active · ${value('inactiveStores', 0)} inactive` },
                  ].map(item => (
                    <div key={item.label} className="rounded-lg bg-slate-50 px-3 py-2">
                      <div className="text-[9px] font-bold uppercase tracking-wide text-slate-400">{item.label}</div>
                      <div className="text-[12.5px] font-bold text-slate-900">{item.value}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-500"><span>Store products</span><span>{productsUsed}/{productsLimit}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${(productsUsed / productsLimit) * 100}%`, background: 'var(--sd-s)' }} />
                  </div>
                  <button onClick={() => setModal('change-plan')} className="mt-2 text-[10.5px] font-bold text-[color:var(--sd-s)]">UPGRADE <ChevronRight className="inline h-3 w-3" /></button>
                </div>
              </Card>
              <Card title="Recurring Plan & Payment" desc="Your subscription renews automatically with Stripe. No card data is stored on Safe Dropship servers.">
                <div className="space-y-2">
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                    <span className="text-[11px] text-slate-600">Stripe subscription</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">ACTIVATED</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                    <span className="text-[11px] text-slate-600">Active store</span>
                    <Switch on={value('planActiveStore', true)} label="Active store" onChange={() => { toggle('planActiveStore'); flash('Store status updated') }} />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                    <span className="text-[11px] text-slate-600">Inactive stores</span>
                    <span className="text-[11px] font-bold text-slate-800">{value('inactiveStores', 0)}</span>
                  </div>
                </div>
              </Card>
            </>
          )}

          {/* 3. BILLING ------------------------------------------------- */}
          {tab === 'billing' && (
            <>
              <Card title="Business Information" action={<button onClick={() => { setBusinessDraft(business); setModal('business') }} className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]">EDIT</button>}>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[
                    { label: 'Store Name', fallback: 'Safe Dropship Store' },
                    { label: 'Contact Email', fallback: 'billing@safedropship.com' },
                    { label: 'Full Address', fallback: 'Not set yet' },
                  ].map(item => (
                    <div key={item.label} className="rounded-lg bg-slate-50 px-3 py-2">
                      <div className="text-[9px] font-bold uppercase tracking-wide text-slate-400">{item.label}</div>
                      <div className="truncate text-[11.5px] font-semibold text-slate-800">{business[item.label] || item.fallback}</div>
                    </div>
                  ))}
                </div>
              </Card>
              <Card title="Billing History" desc="Invoices for your Safe Dropship subscription and service fees.">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-[11px]">
                    <thead><tr className="bg-slate-50 text-left text-slate-500"><th className="p-2.5">Date</th><th className="p-2.5">Description</th><th className="p-2.5">Amount</th><th className="p-2.5">Status</th></tr></thead>
                    <tbody>
                      <tr className="border-t border-slate-100"><td className="p-2.5">—</td><td className="p-2.5">No invoices in this period</td><td className="p-2.5">$0.00</td><td className="p-2.5"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600">No charge</span></td></tr>
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}

          {/* 4. APPLICATIONS -------------------------------------------- */}
          {tab === 'applications' && (
            <>
              <Card title="Sales Channel" desc="Stores connected through the App Store. Every connection unlocks 1-click import and order sync." action={<button onClick={() => setModal('add-store')} className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}><Plus className="h-3 w-3" /> Add Stores</button>}>
                <div className="space-y-1.5">
                  {stores.map(store => (
                    <div key={store.platformId} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                      <Store className="h-3.5 w-3.5 text-slate-400" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-semibold text-slate-800">{store.name}</div>
                        <div className="truncate text-[9.5px] text-slate-500">Store ID {store.url} · {store.region}</div>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">Connected</span>
                    </div>
                  ))}
                  {stores.length === 0 && <div className="rounded-lg border border-dashed border-slate-200 py-5 text-center text-[10.5px] text-slate-500">No sales channel connected yet. Add a store to start syncing products and orders.</div>}
                </div>
              </Card>
              <Card title="Supplier" desc="Supplier accounts used for sourcing and automatic order placement." action={<button onClick={() => setModal('add-supplier')} className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}><Plus className="h-3 w-3" /> Add Accounts</button>}>
                <div className="space-y-1.5">
                  {supplierAccounts.map(account => (
                    <div key={account.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                      <span className="flex-1 truncate text-[11.5px] font-semibold text-slate-800">{account.name} <span className="font-normal text-slate-500">· {account.account}</span></span>
                      {account.id === supplierAccounts[0]?.id && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600">Default</span>}
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">Connected</span>
                    </div>
                  ))}
                  {supplierAccounts.length === 0 && <div className="rounded-lg border border-dashed border-slate-200 py-5 text-center text-[10.5px] text-slate-500">No supplier account linked. Add AliExpress, 1688, Temu, Alibaba or CJ Dropshipping.</div>}
                </div>
              </Card>
            </>
          )}

          {/* 5. PRODUCTS ------------------------------------------------ */}
          {tab === 'products' && (
            <>
              <Card title="Send product information to Store">
                <div className="space-y-1.5">
                  <Radio name="productCost" label="Send product cost to Store" checked={value<string>('sendCost', 'product') === 'product'} onChange={() => { set('sendCost', 'product'); flash('Product cost sync selected') }} />
                  <Radio name="productCost" label="Send product and shipping cost to Store" checked={value<string>('sendCost', 'product') === 'shipping'} onChange={() => { set('sendCost', 'shipping'); flash('Product and shipping cost sync selected') }} />
                </div>
              </Card>
              <Card title="Automatic Inventory Update">
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block"><span className="sd-label">When product is out of stock</span>
                    <select value={value('stockProduct', 'Do Nothing')} onChange={event => set('stockProduct', event.target.value)} className={`${input} mt-1`}>
                      {['Do Nothing', 'Set as draft', 'Set quantity to zero on store'].map(option => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                  <label className="block"><span className="sd-label">When variant is out of stock</span>
                    <select value={value('stockVariant', 'Do Nothing')} onChange={event => set('stockVariant', event.target.value)} className={`${input} mt-1`}>
                      {['Do Nothing', 'Remove Variant', 'Set quantity to zero on store'].map(option => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                </div>
              </Card>
              <Card title="Automatic Price Update">
                <div className="flex flex-wrap items-center gap-3">
                  <Check label="Increase" on={value('autoIncrease', true)} onChange={() => toggle('autoIncrease')} />
                  <Check label="Decrease" on={value('autoDecrease', true)} onChange={() => toggle('autoDecrease')} />
                  <label className="flex items-center gap-1 text-[11px] text-slate-600">threshold <input value={value('autoThreshold', '10')} onChange={event => set('autoThreshold', event.target.value)} className={`${input} !w-20 !py-1`} /> %</label>
                </div>
                <div className="mt-2 space-y-1.5">
                  {['Update the product price', 'Update the compared at price', 'Do not update, only notify me'].map(option => (
                    <Radio key={option} name="autoPrice" label={option} checked={value('autoPrice', 'Update the product price') === option} onChange={() => set('autoPrice', option)} />
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button onClick={() => { set('lastManualPrice', new Date().toISOString()); flash('Manual price change applied · 1 time per 30 days') }} className="sd-btn sd-btn-ghost !text-[10.5px]">Manually change store products price</button>
                  <span className="text-[9.5px] text-slate-400">Limit: 1 time 30 days</span>
                </div>
              </Card>
              <Card title="Multilingual Product">
                <div className="flex flex-wrap gap-3">
                  {MULTILINGUAL.map(language => (
                    <Check key={language} label={language} on={((value('languages', ['English']) as string[]).includes(language))} onChange={() => {
                      const current = value<string[]>('languages', ['English'])
                      set('languages', current.includes(language) ? current.filter(item => item !== language) : [...current, language])
                    }} />
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span className="text-[11px] text-slate-700">Use supplier ID as product SKU</span>
                  <Switch on={value('supplierSku', false)} label="Use supplier ID as product SKU" onChange={() => { toggle('supplierSku', false); flash('Supplier SKU preference saved') }} />
                </div>
              </Card>
              <Card title="Product Migration Tool" desc="Migrate products and mappings from one connected store to another.">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="block"><span className="sd-label">Store A</span>
                    <select value={value('migrateFrom', stores[0]?.name ?? '')} onChange={event => set('migrateFrom', event.target.value)} className={`${input} mt-1 !w-40`}>
                      {stores.map(store => <option key={store.platformId}>{store.name}</option>)}
                    </select>
                  </label>
                  <label className="block"><span className="sd-label">Store B</span>
                    <select value={value('migrateTo', stores[1]?.name ?? '')} onChange={event => set('migrateTo', event.target.value)} className={`${input} mt-1 !w-40`}>
                      {stores.map(store => <option key={store.platformId}>{store.name}</option>)}
                    </select>
                  </label>
                  <button
                    onClick={() => {
                      if (stores.length < 2) { notify('Connect two stores before migrating products'); return }
                      const from = String(value('migrateFrom', stores[0].name))
                      const to = String(value('migrateTo', stores[1].name))
                      if (from === to) { notify('Choose two different stores to migrate between'); return }
                      const moving = imported.filter(item => item.store === from)
                      if (moving.length === 0) { notify(`No imported products are assigned to ${from}`); return }
                      setImported(current => current.map(item => (item.store === from ? { ...item, store: to } : item)))
                      setPushed(current => current.filter(id => !moving.some(item => item.id === id)))
                      notify(`${moving.length} product${moving.length === 1 ? '' : 's'} migrated from ${from} to ${to} · push again to publish`)
                    }}
                    disabled={stores.length < 2}
                    className="sd-btn sd-btn-primary text-white disabled:opacity-50" style={{ background: 'var(--sd-s)' }}
                  >Migrate products</button>
                </div>
              </Card>
            </>
          )}

          {/* 6. PRICING ------------------------------------------------- */}
          {tab === 'pricing' && <PricingSettingsPanel />}
          {/* 7. MAPPING ------------------------------------------------- */}
          {tab === 'mapping' && (
            <Card title="Automated Mapping" desc="Map your store's option values to the supplier's values so variants bind automatically.">
              <div className="space-y-2">
                {mapRows.map(row => (
                  <div key={row.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-lg border border-slate-200 p-2">
                    <label className="block"><span className="sd-label">Store Product OptionValue</span><input value={row.storeValue} onChange={event => setMapRows(current => current.map(item => item.id === row.id ? { ...item, storeValue: event.target.value } : item))} className={`${input} !py-1`} placeholder="Black / M" /></label>
                    <label className="block"><span className="sd-label">Supplier Product OptionValue</span><input value={row.supplierValue} onChange={event => setMapRows(current => current.map(item => item.id === row.id ? { ...item, supplierValue: event.target.value } : item))} className={`${input} !py-1`} placeholder="Black-Medium" /></label>
                    <button onClick={() => setMapRows(current => current.filter(item => item.id !== row.id))} className="p-1.5 text-slate-400 hover:text-rose-600" aria-label="Remove mapping"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <button onClick={() => setMapRows(current => [...current, { id: `map-${Date.now()}`, storeValue: '', supplierValue: '' }])} className="sd-btn sd-btn-ghost !text-[10.5px]"><Plus className="h-3 w-3" /> Add mapping</button>
                <span className="self-center text-[9.5px] text-slate-400">{mapRows.length} mapping{mapRows.length === 1 ? '' : 's'} saved as you edit</span>
              </div>
            </Card>
          )}

          {/* 8. ORDERS -------------------------------------------------- */}
          {tab === 'orders' && (
            <>
              <Card title="Supplier order messages">
                <div className="mb-2 flex flex-wrap gap-1">
                  {SUPPLIER_TABS.map(name => (
                    <button key={name} onClick={() => setOrderSupplier(name)} className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold ${orderSupplier === name ? 'text-white' : 'border border-slate-200 text-slate-600'}`} style={orderSupplier === name ? { background: 'var(--sd-s)' } : undefined}>{name}</button>
                  ))}
                </div>
                <label className="block">
                  <span className="sd-label">Default message</span>
                  <textarea
                    value={value(`orderMessage-${orderSupplier}`, '')}
                    onChange={event => set(`orderMessage-${orderSupplier}`, event.target.value.slice(0, 1000))}
                    rows={3}
                    className={`${input} mt-1`}
                    placeholder="Blind-ship this order. Do not include any invoice, price tag or supplier branding."
                  />
                  <span className="mt-0.5 block text-right text-[9px] text-slate-400">{String(value(`orderMessage-${orderSupplier}`, '')).length}/1000</span>
                </label>
                <input value={value(`channelMessage-${orderSupplier}`, '')} onChange={event => set(`channelMessage-${orderSupplier}`, event.target.value)} placeholder="Store-specific supplier message" className={`${input} mt-2`} />
                <p className="mt-1 text-[9.5px] text-slate-400">Messages save as you type and are attached to every {orderSupplier} order.</p>
              </Card>

              <Card title="Phone Number Optimization" desc="Override the buyer phone when a supplier requires a local number.">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] text-slate-700">Override phone number</span>
                  <Switch on={value('overridePhone', false)} label="Override phone number" onChange={() => toggle('overridePhone', false)} />
                  <input value={value('phoneOverride', '')} onChange={event => set('phoneOverride', event.target.value)} placeholder="+1 555 010 0000" className={`${input} !w-52`} />
                </div>
                <div className="mt-3 space-y-1.5">
                  {phoneRows.map(row => (
                    <div key={row.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px]">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      <span className="w-32 font-semibold text-slate-800">{row.country}</span>
                      <span className="flex-1 text-slate-600">{row.phone}</span>
                      <button onClick={() => setPhoneRows(current => current.filter(item => item.id !== row.id))} className="text-slate-400 hover:text-rose-600" aria-label="Remove phone"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="block"><span className="sd-label">Country</span>
                    <select value={value('phoneCountry', 'Global')} onChange={event => set('phoneCountry', event.target.value)} className={`${input} mt-1 !w-40`}>
                      {['Global', 'United States', 'United Kingdom', 'Brazil', 'France', 'Germany', 'India'].map(option => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                  <label className="block"><span className="sd-label">Default phone</span>
                    <input value={value('phoneDefault', '')} onChange={event => set('phoneDefault', event.target.value)} placeholder="+1 555 010 0000" className={`${input} mt-1 !w-44`} />
                  </label>
                  <button
                    onClick={() => {
                      setPhoneRows(current => [...current, { id: `phone-${Date.now()}`, country: value('phoneCountry', 'Global'), phone: value('phoneDefault', '') }])
                      flash('Default phone number saved')
                    }}
                    className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]"
                  ><Plus className="h-3 w-3" /> Add</button>
                </div>
              </Card>

              <Card title="Automation">
                <div className="space-y-1.5">
                  {[
                    ['autoPlace', 'Automatically place orders to supplier'],
                    ['autoSyncOrders', 'Synchronize store orders'],
                    ['autoSyncNotes', 'Synchronize store order notes'],
                    ['autoSyncNumbers', 'Order Details Synchronization (sync order numbers to store)'],
                  ].map(([key, label]) => (
                    <div key={key} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                      <span className="text-[11px] text-slate-700">{label}</span>
                      <Switch on={value(key, key === 'autoPlace')} label={label} onChange={() => { toggle(key, key === 'autoPlace'); flash(`${label} updated`) }} />
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <label className="block"><span className="sd-label">From</span><input type="date" value={value('syncFrom', '')} onChange={event => set('syncFrom', event.target.value)} className={`${input} mt-1 !w-36`} /></label>
                  <label className="block"><span className="sd-label">To</span><input type="date" value={value('syncTo', '')} onChange={event => set('syncTo', event.target.value)} className={`${input} mt-1 !w-36`} /></label>
                  <button
                    onClick={() => {
                      if (stores.length === 0) { notify('Connect a store before syncing orders'); return }
                      stores.forEach(store => markSynced(store.platformId))
                      flash(`Orders synced for ${stores.length} store${stores.length === 1 ? '' : 's'} · ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`)
                    }}
                    className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}
                  >Sync now</button>
                </div>
              </Card>
            </>
          )}

          {/* 9. SHIPPING ------------------------------------------------ */}
          {tab === 'shipping' && (
            <>
              <Card title="Global shipping method based on condition">
                <div className="mb-2 flex flex-wrap gap-1">
                  {SUPPLIER_TABS.map(name => (
                    <button key={name} onClick={() => setShipSupplier(name)} className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-bold ${shipSupplier === name ? 'text-white' : 'border border-slate-200 text-slate-600'}`} style={shipSupplier === name ? { background: 'var(--sd-s)' } : undefined}>{name}</button>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <Radio name="shipMode" label="Basic Shipping Method" checked={value<string>('shipMode', 'basic') === 'basic'} onChange={() => set('shipMode', 'basic')} />
                  <Radio name="shipMode" label="Advanced Shipping Method" checked={value<string>('shipMode', 'basic') === 'advanced'} onChange={() => set('shipMode', 'advanced')} />
                </div>

                {value<string>('shipMode', 'basic') === 'basic' ? (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <label className="block"><span className="sd-label">Country</span>
                      <select value={value('shipCountry', 'Global')} onChange={event => set('shipCountry', event.target.value)} className={`${input} mt-1 !w-36`}>
                        {['Global', 'United States', 'United Kingdom', 'Canada', 'Australia', 'Germany', 'India'].map(option => <option key={option}>{option}</option>)}
                      </select>
                    </label>
                    <label className="block"><span className="sd-label">Shipping Method</span>
                      <select value={value('shipMethod', 'Safe Dropship Express')} onChange={event => set('shipMethod', event.target.value)} className={`${input} mt-1 !w-44`}>
                        {['Safe Dropship Express', 'YunExpress', 'DHL Express', 'FedEx Priority', '4PX'].map(option => <option key={option}>{option}</option>)}
                      </select>
                    </label>
                    <label className="block"><span className="sd-label">Avg. days</span><input value={value('shipDays', '5-8')} onChange={event => set('shipDays', event.target.value)} className={`${input} mt-1 !w-24`} /></label>
                    <label className="block"><span className="sd-label">Avg. cost</span><input value={value('shipCost', '4.20')} onChange={event => set('shipCost', event.target.value)} className={`${input} mt-1 !w-24`} /></label>
                    <button
                      onClick={() => {
                        setShipRows(current => [...current, { id: `ship-${Date.now()}`, country: value('shipCountry', 'Global'), method: value('shipMethod', 'Safe Dropship Express'), days: value('shipDays', '5-8'), cost: value('shipCost', '4.20') }])
                        flash('Shipping method added')
                      }}
                      className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}
                    ><Plus className="h-3 w-3" /> Add</button>
                  </div>
                ) : (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <label className="block"><span className="sd-label">Price range</span><input value={value('advPriceRange', '0 - 50')} onChange={event => set('advPriceRange', event.target.value)} className={`${input} mt-1`} /></label>
                    <label className="block"><span className="sd-label">Delivery date range</span><input value={value('advDateRange', '5 - 10 days')} onChange={event => set('advDateRange', event.target.value)} className={`${input} mt-1`} /></label>
                    <label className="block"><span className="sd-label">Shipping cost</span><input value={value('advCost', '4.20')} onChange={event => set('advCost', event.target.value)} className={`${input} mt-1`} /></label>
                    <label className="block"><span className="sd-label">Delivery period (days)</span><input value={value('advDays', '7')} onChange={event => set('advDays', event.target.value)} className={`${input} mt-1`} /></label>
                    <div className="sm:col-span-2 flex items-center gap-3">
                      <span className="text-[11px] text-slate-700">Tracking information available</span>
                      <Switch on={value('advTracking', true)} label="Tracking available" onChange={() => toggle('advTracking')} />
                    </div>
                    <div className="sm:col-span-2 space-y-1.5">
                      <Radio name="advPriority" label="When multiple options meet my conditions, I need less cost" checked={value<string>('advPriority', 'cost') === 'cost'} onChange={() => set('advPriority', 'cost')} />
                      <Radio name="advPriority" label="When multiple options meet my conditions, I need less day" checked={value<string>('advPriority', 'cost') === 'days'} onChange={() => set('advPriority', 'days')} />
                    </div>
                  </div>
                )}

                <div className="mt-3 space-y-1.5">
                  {shipRows.map(row => (
                    <div key={row.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10.5px]">
                      <span className="font-bold text-slate-800">{row.country}</span>
                      <span className="text-slate-600">{row.method}</span>
                      <span className="text-slate-500">{row.days} days · ${row.cost}</span>
                      <button onClick={() => setShipRows(current => current.filter(item => item.id !== row.id))} className="ml-auto text-slate-400 hover:text-rose-600" aria-label="Remove shipping method"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>
              </Card>

              <Card title="Global shipping method based on product" desc="Search a supplier product title to attach a product-specific shipping rule.">
                <div className="flex flex-wrap gap-2">
                  <input value={value('shipProductQuery', '')} onChange={event => set('shipProductQuery', event.target.value)} placeholder="Search supplier product title" className={`${input} flex-1`} />
                  <button
                    onClick={() => {
                      const title = String(value('shipProductQuery', '')).trim()
                      if (!title) { notify('Enter a product title first'); return }
                      const rule = `${value('shipMethod', 'Safe Dropship Express')} · ${value('shipDays', '5-8')} days · $${value('shipCost', '4.20')}`
                      setProductRules(current => [{ id: `product-rule-${Date.now()}`, product: title, rule }, ...current.filter(row => row.product.toLowerCase() !== title.toLowerCase())])
                      set('shipProductQuery', '')
                      flash(`Shipping rule attached to “${title}”`)
                    }}
                    className="sd-btn sd-btn-primary text-white" style={{ background: 'var(--sd-s)' }}
                  >Assign rule</button>
                </div>
                <div className="mt-2 space-y-1.5">
                  {productRules.map(row => (
                    <div key={row.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10.5px]">
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">{row.product}</span>
                      <span className="text-slate-500">{row.rule}</span>
                      <button onClick={() => setProductRules(current => current.filter(item => item.id !== row.id))} className="text-slate-400 hover:text-rose-600" aria-label={`Remove rule for ${row.product}`}><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}

          {/* 10. FULFILLMENT -------------------------------------------- */}
          {tab === 'fulfillment' && (
            <>
              <Card title="Fulfillment Preference">
                <label className="mb-2 block"><span className="sd-label">Store</span>
                  <select value={value('fulfillStore', stores[0]?.name ?? 'All stores')} onChange={event => set('fulfillStore', event.target.value)} className={`${input} mt-1 sm:max-w-xs`}>
                    <option>All stores</option>
                    {stores.map(item => <option key={item.platformId}>{item.name}</option>)}
                  </select>
                </label>
                <div className="space-y-1.5">
                  <Radio name="fulfillMode" label="Fulfill items separately" checked={value<string>('fulfillMode', 'separate') === 'separate'} onChange={() => { set('fulfillMode', 'separate'); flash('Fulfill items separately selected') }} />
                  <Radio name="fulfillMode" label="Fulfill items in bulk" checked={value<string>('fulfillMode', 'separate') === 'bulk'} onChange={() => { set('fulfillMode', 'bulk'); flash('Fulfill items in bulk selected') }} />
                </div>
              </Card>
              <Card title="Shipping Confirmation Email Settings">
                <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span className="text-[11px] text-slate-700">Include tracking information in the email</span>
                  <Switch on={value('emailTracking', true)} label="Include tracking information" onChange={() => toggle('emailTracking')} />
                </div>
                <label className="mt-2 block"><span className="sd-label">Email template</span>
                  <textarea value={value('emailTemplate', 'Hi {{customer_name}}, your order {{order_id}} has shipped. Track it here: {{tracking_url}}')} onChange={event => set('emailTemplate', event.target.value)} rows={3} className={`${input} mt-1`} />
                </label>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <label className="block"><span className="sd-label">Ship to country</span>
                    <select value={value('emailCountry', 'Global')} onChange={event => set('emailCountry', event.target.value)} className={`${input} mt-1`}>
                      {['Global', 'United States', 'United Kingdom', 'Canada', 'Australia', 'Europe', 'India'].map(option => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                  <label className="block"><span className="sd-label">Shipping carrier</span>
                    <select value={value('emailCarrier', 'USPS')} onChange={event => set('emailCarrier', event.target.value)} className={`${input} mt-1`}>
                      {['USPS', 'DHL', 'FedEx', 'Yanwen', 'Cainiao', '4PX', 'YunExpress'].map(option => <option key={option}>{option}</option>)}
                    </select>
                  </label>
                  <label className="block"><span className="sd-label">Custom tracking URL</span>
                    <input value={value('trackingUrl', 'https://track.aftership.com/{{tracking_number}}')} onChange={event => set('trackingUrl', event.target.value)} className={`${input} mt-1`} />
                  </label>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <span className="flex items-center gap-1 text-[9.5px] text-slate-400"><Info className="h-3 w-3" /> Saved as you edit · applied to every future tracking update</span>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* MODALS ------------------------------------------------------ */}
      {modal === 'staff-plan' && (
        <Modal title="Subscribe / Upgrade Staff Plan" onClose={() => setModal(null)}>
          <div className="mb-2 flex gap-1 rounded-lg bg-slate-100 p-0.5">
            {(['monthly', 'yearly'] as const).map(cycle => (
              <button key={cycle} onClick={() => setBillingCycle(cycle)} className={`flex-1 rounded-md px-3 py-1.5 text-[11px] font-bold capitalize ${billingCycle === cycle ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
                {cycle}{cycle === 'yearly' ? ' · 20% OFF' : ''}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            {[
              { name: 'Advanced', price: 19.9, seats: '5 staff accounts' },
              { name: 'Pro', price: 29.9, seats: '10 staff accounts' },
              { name: 'Enterprise', price: 49.9, seats: '50 staff accounts' },
            ].map(item => {
              const price = billingCycle === 'yearly' ? (item.price * 0.8).toFixed(2) : item.price.toFixed(2)
              return (
                <label key={item.name} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50">
                  <input type="radio" name="staffPlan" defaultChecked={item.name === 'Advanced'} className="accent-[color:var(--sd-s)]" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-bold text-slate-900">{item.name} <span className="font-normal text-slate-500">· up to {item.seats}</span></div>
                    <div className="text-[10px] text-slate-500">Calendar sync, order routing and per-staff permissions.</div>
                  </div>
                  <div className="text-right text-sm font-extrabold text-slate-900">${price}<span className="block text-[9px] font-normal text-slate-400">/mo</span></div>
                </label>
              )
            })}
          </div>
          <div className="mt-3">
            <div className="sd-label mb-1">Payment option</div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setPaymentOption('card')} className={`rounded-lg border px-2.5 py-2 text-[10.5px] font-bold ${paymentOption === 'card' ? 'border-[color:var(--sd-s)] text-[color:var(--sd-s)]' : 'border-slate-200 text-slate-600'}`}>Credit Card · Visa / Mastercard / Amex</button>
              <button onClick={() => setPaymentOption('paypal')} className={`rounded-lg border px-2.5 py-2 text-[10.5px] font-bold ${paymentOption === 'paypal' ? 'border-[color:var(--sd-s)] text-[color:var(--sd-s)]' : 'border-slate-200 text-slate-600'}`}>PayPal</button>
            </div>
          </div>
          <button
            onClick={() => {
              if (!staffDraft.email.trim()) { notify('Enter the staff email address first'); return }
              setStaff(current => [...current, { id: `staff-${Date.now()}`, email: staffDraft.email.trim(), role: staffDraft.role }])
              setStaffDraft({ email: '', role: 'Staff' })
              setModal(null)
              flash('Staff plan subscribed · invitation sent')
            }}
            className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
          >Subscribe Now</button>
        </Modal>
      )}

      {modal === 'affiliate-join' && (
        <Modal title="Join Safe Dropship Affiliate Program" onClose={() => setModal(null)}>
          <p className="mb-2 rounded-lg bg-emerald-50 px-2.5 py-2 text-[10.5px] font-semibold text-emerald-700">Zero joining fee · commissions paid monthly</p>
          {[
            { key: 'paypal', label: 'PayPal Email', placeholder: 'you@paypal.com' },
            { key: 'channel', label: 'Channel Name', placeholder: 'My deals channel' },
            { key: 'invite', label: 'Invite Code (Optional)', placeholder: 'SD-REFERRAL' },
          ].map(field => (
            <label key={field.key} className="mt-2 block"><span className="sd-label">{field.label}</span>
              <input value={value(`affiliate-${field.key}`, '')} onChange={event => set(`affiliate-${field.key}`, event.target.value)} placeholder={field.placeholder} className={`${input} mt-1`} />
            </label>
          ))}
          <button
            onClick={() => {
              if (!String(value('affiliate-paypal', '')).trim() || !String(value('affiliate-channel', '')).trim()) { notify('Add your PayPal email and channel name'); return }
              set('affiliateJoined', true)
              setModal(null)
              flash('Affiliate account created · your referral link is live')
            }}
            className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
          >Create Account</button>
        </Modal>
      )}

      {modal === 'affiliate-dashboard' && (
        <Modal title="Affiliate Partner Dashboard" onClose={() => setModal(null)}>
          <div className="rounded-lg border border-slate-200 p-2.5">
            <div className="sd-label">Referral link</div>
            <div className="mt-1 flex gap-1.5">
              <input readOnly value={referralLink} className={`${input} !text-[10.5px]`} />
              <button
                onClick={() => { void navigator.clipboard.writeText(referralLink).then(() => flash('Referral link copied')).catch(() => flash('Copy was blocked — select the link to copy it')) }}
                className="sd-btn sd-btn-ghost shrink-0 !px-2 !text-[10px]"
              >Copy</button>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[
              { label: 'Clicks', value: String(value('affiliateClicks', 0)) },
              { label: 'Signups', value: String(value('affiliateSignups', 0)) },
              { label: 'Commission', value: '$0.00' },
            ].map(item => (
              <div key={item.label} className="rounded-lg bg-slate-50 p-2 text-center">
                <div className="text-base font-extrabold text-slate-900">{item.value}</div>
                <div className="text-[9px] text-slate-500">{item.label}</div>
              </div>
            ))}
          </div>
          <button onClick={() => { setModal('affiliate-join') }} className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}>{value('affiliateJoined', false) ? 'Edit affiliate details' : 'Join the program'}</button>
        </Modal>
      )}

      {modal === 'business' && (
        <Modal title="Edit Business Info" onClose={() => setModal(null)}>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['Business Name', 'Store Name'], ['Contact Email', 'Contact Email'], ['Country', 'Country'],
              ['State', 'State'], ['City', 'City'], ['Zip Code', 'Zip Code'], ['Street Address', 'Street Address'],
            ].map(([key, label]) => (
              <label key={key} className={`block ${key === 'Street Address' ? 'col-span-2' : ''}`}>
                <span className="sd-label">{label}</span>
                <input value={businessDraft[key] ?? ''} onChange={event => setBusinessDraft({ ...businessDraft, [key]: event.target.value })} className={`${input} mt-1`} />
              </label>
            ))}
          </div>
          <button
            onClick={() => { setBusiness(businessDraft); setModal(null); flash('Business information saved') }}
            className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
          >SAVE</button>
        </Modal>
      )}

      {modal === 'add-store' && (
        <Modal title="Add Store" onClose={() => setModal(null)}>
          <p className="mb-2 text-[10.5px] text-slate-500">Choose a sales channel. Installation and authorization happen in the App Store and Store Connection Center.</p>
          <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto">
            {STORE_PLATFORMS.map(platform => (
              <button
                key={platform.id}
                onClick={() => { set('pendingStore', platform.id); setModal(null); flash(`${platform.name} selected · open Apps → ${platform.name} to connect`) }}
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5 text-left text-[10.5px] font-semibold text-slate-700 hover:border-[color:var(--sd-s)]"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded text-[9px] font-bold text-white" style={{ background: platform.color }}>{platform.initial}</span>
                {platform.name}
              </button>
            ))}
          </div>
        </Modal>
      )}

      {modal === 'add-supplier' && (
        <Modal title="Add Supplier Account" onClose={() => setModal(null)}>
          <label className="block"><span className="sd-label">Supplier</span>
            <select value={supplierDraft.name} onChange={event => setSupplierDraft({ ...supplierDraft, name: event.target.value })} className={`${input} mt-1`}>
              {['AliExpress', '1688 Dropshipping', 'Temu', 'Alibaba', 'CJ Dropshipping', 'BigBuy'].map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="mt-2 block"><span className="sd-label">Account email / ID</span>
            <input value={supplierDraft.account} onChange={event => setSupplierDraft({ ...supplierDraft, account: event.target.value })} placeholder="seller@supplier.com" className={`${input} mt-1`} />
          </label>
          <button
            onClick={() => {
              if (!supplierDraft.account.trim()) { notify('Enter the supplier account ID'); return }
              setSupplierAccounts(current => [...current, { id: `sup-${Date.now()}`, name: supplierDraft.name, account: supplierDraft.account.trim() }])
              setSupplierDraft({ name: 'AliExpress', account: '' })
              setModal(null)
              flash(`${supplierDraft.name} account connected`)
            }}
            className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
          >Add account</button>
          <div className="mt-2 text-[9.5px] text-slate-400">{activeSuppliers.filter(item => item.connected).length} of {SUPPLIER_TABS.length} suppliers connected. Authorization happens on the supplier's own secure page.</div>
        </Modal>
      )}

      {modal === 'change-plan' && (
        <Modal title="Change Plan" onClose={() => setModal(null)}>
          <div className="space-y-2">
            {[
              { name: 'Basic', price: '$0/mo', note: '1 store · 1,000 products' },
              { name: 'Advanced', price: '$19.9/mo', note: '3 stores · 3,000 products' },
              { name: 'Pro', price: '$29.9/mo', note: '10 stores · unlimited products' },
            ].map(item => (
              <button
                key={item.name}
                onClick={() => { setPlan(item.name); set('billingCycle', billingCycle === 'yearly' ? 'Yearly' : 'Monthly'); setModal(null); flash(`${item.name} plan activated`) }}
                className="flex w-full items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-left hover:border-[color:var(--sd-s)] hover:bg-slate-50"
              >
                <DollarSign className="h-4 w-4 text-[color:var(--sd-s)]" />
                <span className="min-w-0 flex-1"><span className="block text-[12px] font-bold text-slate-900">{item.name}</span><span className="block text-[10px] text-slate-500">{item.note}</span></span>
                <span className="text-xs font-extrabold text-slate-900">{item.price}</span>
              </button>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5">
            <button onClick={() => setBillingCycle('monthly')} className={`flex-1 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold ${billingCycle === 'monthly' ? 'border-[color:var(--sd-s)] text-[color:var(--sd-s)]' : 'border-slate-200'}`}>Monthly</button>
            <button onClick={() => setBillingCycle('yearly')} className={`flex-1 rounded-lg border px-2 py-1.5 text-[10.5px] font-bold ${billingCycle === 'yearly' ? 'border-[color:var(--sd-s)] text-[color:var(--sd-s)]' : 'border-slate-200'}`}>Yearly · 20% OFF</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
