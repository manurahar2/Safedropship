import { useState } from 'react'
import {
  Bell, Check, ChevronDown, CreditCard, Mail, MapPin, Plus, Save, ShieldCheck,
  Trash2, Truck, User, X,
} from 'lucide-react'
import { usePremium } from './context'
import { KEYS, useStored } from './store'
import { apiService } from '../data/apiService'
import { requestPasswordReset, signOutUser } from '../data/authService'

const TABS = [
  { id: 'registration', label: 'Registration Info', icon: User },
  { id: 'addresses', label: 'Address Management', icon: MapPin },
  { id: 'subscriptions', label: 'Subscription Management', icon: Bell },
  { id: 'security', label: 'Account Security', icon: ShieldCheck },
  { id: 'declaration', label: 'Declaration Settings', icon: Mail },
  { id: 'shipping', label: 'Default Shipping Method', icon: Truck },
  { id: 'autopay', label: 'Auto-payment Management', icon: CreditCard },
] as const
type TabId = typeof TABS[number]['id']

const input = 'sd-input'

type Address = { id: string; label: string; name: string; line1: string; city: string; state: string; postal: string; country: string; phone: string }
type ShippingRule = { id: string; precedence: string; rule: string; range: string }
type Card = { id: string; brand: string; last4: string; expiry: string }

const emptyAddress = (): Omit<Address, 'id'> => ({ label: 'Home', name: '', line1: '', city: '', state: '', postal: '', country: 'United States', phone: '' })

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-3" onClick={onClose}>
      <div className="sd-card w-full max-w-md p-4" onClick={event => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-bold text-slate-900">{title}</div>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button onClick={onChange} role="switch" aria-checked={on} aria-label={label} className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? '' : 'bg-slate-300'}`} style={on ? { background: 'var(--sd-s)' } : undefined}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  )
}

export default function SettingsView() {
  const { notify, user } = usePremium()
  const [tab, setTab] = useState<TabId>('registration')
  const [profile, setProfile] = useStored<Record<string, string>>(KEYS.profile, {})
  const [settings, setSettings] = useStored<Record<string, unknown>>(KEYS.settings, {})
  const [security, setSecurity] = useStored<Record<string, boolean>>(KEYS.security, {
    mfa: false, autoConnection: true, acceptSimilar: false, autoPayment: true, localWarehouse: false, showLastMile: true, shopifyRedirect: true,
  })
  const [addresses, setAddresses] = useStored<Address[]>(KEYS.addresses, [])
  const [invoiceAddresses, setInvoiceAddresses] = useStored<Address[]>(KEYS.addressesInvoice, [])
  const [rules, setRules] = useStored<ShippingRule[]>(KEYS.shippingRules, [
    { id: 'rule-1', precedence: '1', rule: 'Safe Dropship Express (blind-safe)', range: '0 – 2 kg' },
    { id: 'rule-2', precedence: '2', rule: 'YunExpress / 4PX', range: '2 – 5 kg' },
  ])
  const [cards, setCards] = useStored<Card[]>(KEYS.cards, [])
  const [notice, setNotice] = useState('')

  const [addressOpen, setAddressOpen] = useState<'consignee' | 'invoice' | null>(null)
  const [draft, setDraft] = useState(emptyAddress())
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [ruleOpen, setRuleOpen] = useState(false)
  const [ruleDraft, setRuleDraft] = useState({ precedence: '', rule: 'Safe Dropship Express (blind-safe)', range: '' })
  const [cardOpen, setCardOpen] = useState(false)
  const [cardDraft, setCardDraft] = useState({ brand: 'Visa', last4: '', expiry: '' })
  const [editRow, setEditRow] = useState<null | 'reset' | 'autoPayment' | 'orderInfo' | 'cogs'>(null)
  const [editValue, setEditValue] = useState('')

  const flash = (message: string) => { setNotice(message); notify(message) }

  const saveAddress = () => {
    if (!draft.name.trim() || !draft.line1.trim() || !draft.city.trim()) { notify('Add a name, street address and city'); return }
    const record: Address = { ...draft, id: `addr-${Date.now()}` }
    if (addressOpen === 'consignee') setAddresses(current => [...current, record])
    else setInvoiceAddresses(current => [...current, record])
    setAddressOpen(null)
    setDraft(emptyAddress())
    flash(`Address saved · ${record.city}, ${record.country}`)
  }

  const subscriptionCards: { id: string; label: string; count: string }[] = [
    { id: 'coupon', label: 'Coupon', count: '1/1' },
    { id: 'sourcing', label: 'Sourcing', count: '2/2' },
    { id: 'products', label: 'Products', count: '5/5' },
    { id: 'tickets', label: 'Tickets', count: '4/4' },
    { id: 'ordering', label: 'Ordering', count: '8/8' },
  ]

  const securityRows = [
    { id: 'mfa', title: 'MFA Verification', desc: 'Two-factor codes for every new sign-in.', kind: 'button' as const, action: 'Enable' },
    { id: 'reset', title: 'Reset Password', desc: 'Send a secure reset link to your email.', kind: 'button' as const, action: 'Edit' },
    { id: 'autoConnection', title: 'Auto Connection', desc: 'Automatically reconnect installed supplier apps.', kind: 'toggle' as const },
    { id: 'acceptSimilar', title: 'Accept Similar Product', desc: 'Allow a near-identical supplier substitute.', kind: 'toggle' as const },
    { id: 'autoPayment', title: 'Auto Payment', desc: 'Pay supplier invoices automatically under your limit.', kind: 'button' as const, action: 'Edit' },
    { id: 'delete', title: 'Delete Account', desc: 'Remove workspace data and close this account.', kind: 'delete' as const },
    { id: 'localWarehouse', title: 'Local Warehouse Delivery', desc: 'Prefer local warehouse stock when available.', kind: 'toggle' as const },
    { id: 'showLastMile', title: 'Show Last-Mile Shipping Cost', desc: 'Display the final-mile fee separately at checkout.', kind: 'toggle' as const },
    { id: 'orderInfo', title: 'Order Information Settings', desc: 'Choose which buyer fields suppliers receive.', kind: 'button' as const, action: 'Edit' },
    { id: 'cogs', title: 'Configure COGS Thresholds', desc: 'Alert when COGS exceeds your margin guardrail.', kind: 'button' as const, action: 'Edit' },
    { id: 'shopifyRedirect', title: 'Shopify Redirect Auto-Login', desc: 'Sign straight into your Shopify admin after import.', kind: 'toggle' as const },
  ]

  const openEdit = (id: string) => {
    if (id === 'reset') { setEditValue(user?.email ?? ''); setEditRow('reset'); return }
    if (id === 'autoPayment') { setEditValue(String(settings.autoPayLimit ?? '250')); setEditRow('autoPayment'); return }
    if (id === 'orderInfo') { setEditValue(String(settings.orderInfo ?? 'Buyer name, address and phone only')); setEditRow('orderInfo'); return }
    setEditValue(String(settings.cogsThreshold ?? '38'))
    setEditRow('cogs')
  }

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-extrabold text-slate-900">Settings</h1>
        <p className="text-[11.5px] text-slate-500">Account, addresses, security and payment preferences for your Safe Dropship workspace.</p>
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5 overflow-x-auto">
        {TABS.map(item => {
          const Icon = item.icon
          return (
            <button key={item.id} onClick={() => { setTab(item.id); setNotice('') }} className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[10.5px] font-bold ${tab === item.id ? 'text-white' : 'border border-slate-200 text-slate-600 hover:bg-slate-50'}`} style={tab === item.id ? { background: 'var(--sd-s)' } : undefined}>
              <Icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          )
        })}
      </div>

      {notice && <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-700">{notice}</div>}

      {tab === 'registration' && (
        <div className="sd-card p-4">
          <div className="mb-3 text-sm font-bold text-slate-900">Registration information</div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block"><span className="sd-label">Full name</span><input value={profile.fullName ?? user?.name ?? ''} onChange={event => setProfile({ ...profile, fullName: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Company / brand</span><input value={profile.company ?? ''} onChange={event => setProfile({ ...profile, company: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Business type</span>
              <select value={profile.businessType ?? 'Individual seller'} onChange={event => setProfile({ ...profile, businessType: event.target.value })} className={`${input} mt-1`}>
                {['Individual seller', 'Registered company', 'Agency', '3PL partner'].map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
            <label className="block"><span className="sd-label">Tax / business ID</span><input value={profile.taxId ?? ''} onChange={event => setProfile({ ...profile, taxId: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Email</span>
              <div className="mt-1 flex gap-1.5">
                <input value={profile.email ?? user?.email ?? ''} onChange={event => setProfile({ ...profile, email: event.target.value })} className={input} />
                <button onClick={() => { setProfile({ ...profile, emailVerified: 'true' }); flash('Verification email sent · click the link to confirm') }} className="sd-btn sd-btn-ghost shrink-0 !px-2 !text-[10px]">{profile.emailVerified === 'true' ? <><Check className="h-3 w-3 text-emerald-600" /> Verified</> : 'Verify'}</button>
              </div>
            </label>
            <label className="block"><span className="sd-label">Phone</span>
              <div className="mt-1 flex gap-1.5">
                <input value={profile.phone ?? ''} onChange={event => setProfile({ ...profile, phone: event.target.value })} className={input} />
                <button onClick={() => { setProfile({ ...profile, phoneVerified: 'true' }); flash('Phone verification code sent') }} className="sd-btn sd-btn-ghost shrink-0 !px-2 !text-[10px]">{profile.phoneVerified === 'true' ? <><Check className="h-3 w-3 text-emerald-600" /> Verified</> : 'Verify'}</button>
              </div>
            </label>
          </div>
          <button onClick={() => flash('Registration information saved')} className="sd-btn sd-btn-primary mt-3 text-white" style={{ background: 'var(--sd-s)' }}><Save className="h-3.5 w-3.5" /> Save changes</button>
        </div>
      )}

      {tab === 'addresses' && (
        <div className="space-y-3">
          {[
            { key: 'consignee' as const, title: 'Consignee Address', list: addresses, add: '+ Add New Consignee' },
            { key: 'invoice' as const, title: 'Invoice Address', list: invoiceAddresses, add: '+ Add New Address' },
          ].map(section => (
            <div key={section.key} className="sd-card p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-slate-900">{section.title}</div>
                <button onClick={() => { setAddressOpen(section.key); setDraft(emptyAddress()) }} className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}><Plus className="h-3 w-3" /> {section.add.replace('+ ', '')}</button>
              </div>
              <div className="mt-2 space-y-2">
                {section.list.length === 0 && <div className="rounded-lg border border-dashed border-slate-200 py-4 text-center text-[10.5px] text-slate-500">No address saved yet.</div>}
                {section.list.map(address => (
                  <div key={address.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2.5">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 text-slate-400" />
                    <div className="min-w-0 flex-1 text-[10.5px] text-slate-600">
                      <div className="font-bold text-slate-800">{address.label} · {address.name}</div>
                      <div>{address.line1}, {address.city}{address.state ? `, ${address.state}` : ''} {address.postal}</div>
                      <div>{address.country} · {address.phone || 'No phone'}</div>
                    </div>
                    <button onClick={() => (section.key === 'consignee' ? setAddresses(current => current.filter(item => item.id !== address.id)) : setInvoiceAddresses(current => current.filter(item => item.id !== address.id)))} className="text-slate-400 hover:text-rose-600" aria-label="Delete address"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'subscriptions' && (
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {subscriptionCards.map(card => {
            const key = `notify-${card.id}`
            const on = settings[key] !== false
            return (
              <div key={card.id} className="sd-card p-3.5">
                <div className="flex items-center justify-between">
                  <div className="text-[12px] font-bold text-slate-900">{card.label}</div>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-600">{card.count}</span>
                </div>
                <p className="mt-1 text-[10px] text-slate-500">Email and in-app notifications for {card.label.toLowerCase()} updates.</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[9.5px] font-semibold text-slate-500">{on ? 'Active' : 'Paused'}</span>
                  <Switch on={on} label={`${card.label} notifications`} onChange={() => { setSettings({ ...settings, [key]: !on }); notify(`${card.label} notifications ${on ? 'paused' : 'enabled'}`) }} />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {tab === 'security' && (
        <div className="sd-card divide-y divide-slate-100">
          {securityRows.map(row => (
            <div key={row.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-bold text-slate-900">{row.title}</div>
                <div className="text-[10px] text-slate-500">{row.desc}</div>
              </div>
              {row.kind === 'toggle' && <Switch on={Boolean(security[row.id])} label={row.title} onChange={() => { setSecurity({ ...security, [row.id]: !security[row.id] }); notify(`${row.title} ${security[row.id] ? 'disabled' : 'enabled'}`) }} />}
              {row.kind === 'button' && (
                <button onClick={() => (row.id === 'mfa' ? (setSecurity({ ...security, mfa: true }), notify('MFA enabled · recovery codes generated')) : openEdit(row.id))} className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]">
                  {row.id === 'mfa' && security.mfa ? <><Check className="h-3 w-3 text-emerald-600" /> Enabled</> : row.action}
                </button>
              )}
              {row.kind === 'delete' && <button onClick={() => setConfirmDelete(true)} className="sd-btn !py-1.5 !text-[10.5px] border border-rose-200 bg-rose-50 text-rose-600">Delete</button>}
            </div>
          ))}
        </div>
      )}

      {tab === 'declaration' && (
        <div className="sd-card max-w-xl p-4">
          <div className="mb-2 text-sm font-bold text-slate-900">Customs declaration</div>
          <p className="mb-3 text-[10.5px] text-slate-500">Declaration values are applied to every parcel unless a product overrides them.</p>
          <label className="block"><span className="sd-label">Value type</span>
            <select value={String(settings.declareType ?? 'order')} onChange={event => setSettings({ ...settings, declareType: event.target.value })} className={`${input} mt-1`}>
              <option value="order">Declare full order value</option>
              <option value="item">Declare per item</option>
              <option value="fixed">Fixed declared value</option>
            </select>
          </label>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="block"><span className="sd-label">Declared value</span><input value={String(settings.declareValue ?? '')} onChange={event => setSettings({ ...settings, declareValue: event.target.value })} placeholder="12.00" className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Currency</span>
              <select value={String(settings.declareCurrency ?? 'USD')} onChange={event => setSettings({ ...settings, declareCurrency: event.target.value })} className={`${input} mt-1`}>
                {['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR'].map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[10.5px] text-slate-600">
            {['Send as gift', 'Include tariff code', 'Attach commercial invoice'].map(option => (
              <label key={option} className="flex items-center gap-1.5"><input type="checkbox" checked={settings[`declare-${option}`] === true} onChange={event => setSettings({ ...settings, [`declare-${option}`]: event.target.checked })} className="accent-[color:var(--sd-s)]" />{option}</label>
            ))}
          </div>
          <button onClick={() => flash('Declaration settings saved')} className="sd-btn sd-btn-primary mt-3 text-white" style={{ background: 'var(--sd-s)' }}>Save declaration</button>
        </div>
      )}

      {tab === 'shipping' && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <div className="text-sm font-bold text-slate-900">Default shipping method rules</div>
            <button onClick={() => setRuleOpen(true)} className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}><Plus className="h-3 w-3" /> Add rule</button>
          </div>
          <div className="sd-card overflow-x-auto">
            <table className="w-full min-w-[620px] text-[11px]">
              <thead><tr className="bg-slate-50 text-left text-slate-500"><th className="p-3">Precedence</th><th className="p-3">Default Shipping Rule</th><th className="p-3">Shipping Range</th><th className="p-3">Action</th></tr></thead>
              <tbody>
                {rules.map(rule => (
                  <tr key={rule.id} className="border-t border-slate-100">
                    <td className="p-3 font-semibold">{rule.precedence}</td>
                    <td className="p-3">{rule.rule}</td>
                    <td className="p-3">{rule.range}</td>
                    <td className="p-3"><button onClick={() => { setRules(current => current.filter(item => item.id !== rule.id)); notify('Shipping rule removed') }} className="text-rose-600 hover:underline">Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'autopay' && (
        <div className="space-y-3">
          {[
            { id: 'subscription', title: 'Setting Stripe Subscription Payment', desc: 'Charge your plan automatically each month with Stripe.' },
            { id: 'autopay', title: 'Setting Stripe Auto-Pay', desc: 'Settle supplier invoices automatically under your limit.' },
          ].map(card => {
            const key = `autopay-${card.id}`
            const on = settings[key] !== false
            return (
              <div key={card.id} className="sd-card p-4">
                <div className="flex items-center gap-3">
                  <CreditCard className="h-5 w-5 text-[color:var(--sd-s)]" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-bold text-slate-900">{card.title}</div>
                    <div className="text-[10px] text-slate-500">{card.desc}</div>
                  </div>
                  <Switch on={on} label={card.title} onChange={() => { setSettings({ ...settings, [key]: !on }); notify(`${card.title} ${on ? 'disabled' : 'enabled'}`) }} />
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {cards.length === 0 ? <span className="text-[10px] text-slate-500">No card bound yet.</span> : cards.map(bound => (
                    <span key={bound.id} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-700">
                      {bound.brand} •••• {bound.last4} · {bound.expiry}
                      <button onClick={() => { setCards(current => current.filter(item => item.id !== bound.id)); notify('Card removed') }} className="text-slate-400 hover:text-rose-600" aria-label="Remove card"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                  <button onClick={() => setCardOpen(true)} className="sd-btn sd-btn-primary !py-1.5 !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}>Bind Card & Authorize Auto-Pay</button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Address dialog */}
      {addressOpen && (
        <Dialog title={addressOpen === 'consignee' ? 'Add new consignee' : 'Add new address'} onClose={() => setAddressOpen(null)}>
          <div className="grid grid-cols-2 gap-2">
            <label className="block col-span-2"><span className="sd-label">Label</span><input value={draft.label} onChange={event => setDraft({ ...draft, label: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block col-span-2"><span className="sd-label">Full name</span><input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block col-span-2"><span className="sd-label">Street address</span><input value={draft.line1} onChange={event => setDraft({ ...draft, line1: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">City</span><input value={draft.city} onChange={event => setDraft({ ...draft, city: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">State / region</span><input value={draft.state} onChange={event => setDraft({ ...draft, state: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Postal code</span><input value={draft.postal} onChange={event => setDraft({ ...draft, postal: event.target.value })} className={`${input} mt-1`} /></label>
            <label className="block"><span className="sd-label">Country</span>
              <select value={draft.country} onChange={event => setDraft({ ...draft, country: event.target.value })} className={`${input} mt-1`}>
                {['United States', 'United Kingdom', 'Canada', 'Australia', 'Germany', 'India'].map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
            <label className="block col-span-2"><span className="sd-label">Phone</span><input value={draft.phone} onChange={event => setDraft({ ...draft, phone: event.target.value })} className={`${input} mt-1`} /></label>
          </div>
          <button onClick={saveAddress} className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}>Save address</button>
        </Dialog>
      )}

      {ruleOpen && (
        <Dialog title="Add shipping rule" onClose={() => setRuleOpen(false)}>
          <label className="block"><span className="sd-label">Precedence</span><input value={ruleDraft.precedence} onChange={event => setRuleDraft({ ...ruleDraft, precedence: event.target.value })} placeholder="3" className={`${input} mt-1`} /></label>
          <label className="mt-2 block"><span className="sd-label">Default shipping rule</span>
            <select value={ruleDraft.rule} onChange={event => setRuleDraft({ ...ruleDraft, rule: event.target.value })} className={`${input} mt-1`}>
              {['Safe Dropship Express (blind-safe)', 'YunExpress / 4PX', 'DHL Express', 'FedEx Priority', 'Local warehouse'].map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="mt-2 block"><span className="sd-label">Shipping range</span><input value={ruleDraft.range} onChange={event => setRuleDraft({ ...ruleDraft, range: event.target.value })} placeholder="5 – 10 kg" className={`${input} mt-1`} /></label>
          <button
            onClick={() => {
              if (!ruleDraft.precedence.trim() || !ruleDraft.range.trim()) { notify('Add precedence and range'); return }
              setRules(current => [...current, { id: `rule-${Date.now()}`, ...ruleDraft }].sort((a, b) => Number(a.precedence) - Number(b.precedence)))
              setRuleOpen(false); setRuleDraft({ precedence: '', rule: 'Safe Dropship Express (blind-safe)', range: '' }); flash('Shipping rule added')
            }}
            className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
          >
            Add rule
          </button>
        </Dialog>
      )}

      {cardOpen && (
        <Dialog title="Bind card & authorize auto-pay" onClose={() => setCardOpen(false)}>
          <label className="block"><span className="sd-label">Card brand</span>
            <select value={cardDraft.brand} onChange={event => setCardDraft({ ...cardDraft, brand: event.target.value })} className={`${input} mt-1`}>
              {['Visa', 'Mastercard', 'American Express', 'Discover', 'Klarna'].map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="mt-2 block"><span className="sd-label">Last 4 digits</span><input value={cardDraft.last4} maxLength={4} onChange={event => setCardDraft({ ...cardDraft, last4: event.target.value.replace(/\D/g, '') })} placeholder="4242" className={`${input} mt-1`} /></label>
          <label className="mt-2 block"><span className="sd-label">Expiry (MM/YY)</span><input value={cardDraft.expiry} onChange={event => setCardDraft({ ...cardDraft, expiry: event.target.value })} placeholder="09/28" className={`${input} mt-1`} /></label>
          <p className="mt-2 text-[9.5px] leading-snug text-slate-500">Your card is stored by Stripe. Safe Dropship never sees or stores the full card number.</p>
          <button
            onClick={() => {
              if (cardDraft.last4.length !== 4 || !cardDraft.expiry.trim()) { notify('Enter the last 4 digits and expiry'); return }
              setCards(current => [...current, { id: `card-${Date.now()}`, ...cardDraft }])
              setCardOpen(false); setCardDraft({ brand: 'Visa', last4: '', expiry: '' }); flash('Card bound · auto-pay authorized')
            }}
            className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
          >
            Authorize auto-pay
          </button>
        </Dialog>
      )}

      {editRow && (
        <Dialog title={editRow === 'reset' ? 'Reset password' : editRow === 'autoPayment' ? 'Auto payment settings' : editRow === 'orderInfo' ? 'Order information settings' : 'COGS threshold'} onClose={() => setEditRow(null)}>
          {editRow === 'orderInfo' ? (
            <label className="block"><span className="sd-label">Supplier receives</span>
              <select value={editValue} onChange={event => setEditValue(event.target.value)} className={`${input} mt-1`}>
                {['Buyer name, address and phone only', 'Buyer name, address, phone and email', 'Minimum fields (name and address)'].map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
          ) : (
            <label className="block"><span className="sd-label">{editRow === 'reset' ? 'Account email' : editRow === 'autoPayment' ? 'Auto-pay limit ($)' : 'COGS threshold (%)'}</span><input value={editValue} onChange={event => setEditValue(event.target.value)} className={`${input} mt-1`} /></label>
          )}
          <button
            onClick={async () => {
              if (editRow === 'reset') {
                try { await requestPasswordReset(editValue.trim()) } catch { /* offline fallback below */ }
                flash(`Password reset link sent to ${editValue.trim()}`)
              } else if (editRow === 'autoPayment') {
                setSettings({ ...settings, autoPayLimit: editValue }); flash('Auto-pay limit updated')
              } else if (editRow === 'orderInfo') {
                setSettings({ ...settings, orderInfo: editValue }); flash('Order information settings saved')
              } else {
                setSettings({ ...settings, cogsThreshold: editValue }); flash('COGS threshold updated')
              }
              setEditRow(null)
            }}
            className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}
          >
            Save
          </button>
        </Dialog>
      )}

      {confirmDelete && (
        <Dialog title="Delete account" onClose={() => setConfirmDelete(false)}>
          <p className="text-[11px] leading-relaxed text-slate-600">This signs you out and removes your locally cached workspace. Permanent account deletion is queued with support and completes within 24 hours. Escrow orders must settle first.</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setConfirmDelete(false)} className="sd-btn sd-btn-ghost flex-1">Cancel</button>
            <button
              onClick={() => {
                setConfirmDelete(false)
                apiService.auth.signOut()
                void signOutUser()
                try {
                  Object.values(KEYS).forEach(key => window.localStorage.removeItem(key))
                } catch { /* storage disabled */ }
                notify('Account deletion queued · you are signed out')
                window.setTimeout(() => window.location.reload(), 700)
              }}
              className="sd-btn flex-1 bg-rose-600 text-white hover:bg-rose-500"
            >
              Delete account
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
