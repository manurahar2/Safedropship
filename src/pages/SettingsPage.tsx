import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle, Bell, Building2, CheckCircle2, CreditCard, Download, ExternalLink, Loader2, Lock, LogOut,
  Mail, Puzzle, Save, Settings as Cog, Sparkles, Star, Store, Tag, Truck, User, Zap,
  type LucideIcon,
} from 'lucide-react'
import { EXTENSION_FILES } from '../lib/chromeExtension'
import { downloadBlob, zipTextFiles } from '../lib/zip'
import { apiService } from '../data/apiService'
import { useStore } from '../data/useStore'
import {
  getValidSession, requestPasswordReset, signOutUser, updateAccountEmail,
  type AuthSession,
} from '../data/authService'
import {
  disconnectApp, getConnectedApps, STORE_APPS, SUPPLIER_APPS,
  type AppConnection, type AppDefinition,
} from '../data/appsService'
import {
  CARRIERS, CURRENCIES, SYNC_OPTIONS,
  loadAccountSettings, saveAccountSettings,
  type AccountSettings,
} from '../data/accountService'
import { loadRepackRouting, saveRepackRouting, type RepackRouting } from '../data/repackService'
import { planAllows, planById, planLimitLine, planRank } from '../data/planService'
import { usePlan } from '../data/planContext'
import ReviewsModeration from '../components/ReviewsModeration'

const TABS = [
  { id: 'account', label: 'Account & Profile', icon: User },
  { id: 'stores', label: 'Stores & Suppliers', icon: Store },
  { id: 'pricing', label: 'Pricing & Profit Rules', icon: Tag },
  { id: 'shipping', label: '3PL Repack & Shipping', icon: Truck },
  { id: 'automation', label: 'Import & Automation', icon: Zap },
  { id: 'billing', label: 'Notifications & Billing', icon: CreditCard },
  { id: 'reviews', label: 'Reviews Moderation', icon: Star },
] as const
type TabId = typeof TABS[number]['id']

const inputCls = 'w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-600 disabled:opacity-60 disabled:cursor-not-allowed'

export default function SettingsPage({ notify, onOpenApps }: { notify: (m: string) => void; onOpenApps: () => void }) {
  const navigate = useNavigate()
  const { auth, orders, products } = useStore()
  const { plan, planId, requestUpgrade } = usePlan()
  const [tab, setTab] = useState<TabId>('account')
  const [settings, setSettings] = useState<AccountSettings | null>(null)
  const [session, setSession] = useState<AuthSession | null>(null)
  const [connections, setConnections] = useState<AppConnection[]>([])
  const [routing, setRouting] = useState<RepackRouting | null>(null)
  const [source, setSource] = useState<'cloud' | 'local' | 'default'>('default')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState('')
  const [emailDraft, setEmailDraft] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([loadAccountSettings(), getConnectedApps(), loadRepackRouting(), getValidSession()])
      .then(([account, apps, repack, activeSession]) => {
        if (cancelled) return
        const meta = activeSession?.user.user_metadata
        const merged: AccountSettings = {
          ...account.settings,
          profile: {
            ...account.settings.profile,
            fullName: account.settings.profile.fullName || meta?.name || '',
            brandName: account.settings.profile.brandName || meta?.company || '',
          },
          shipping: {
            ...account.settings.shipping,
            warehouseId: account.settings.shipping.warehouseId || repack.routing.activeWarehouseId || '',
          },
        }
        setSettings(merged)
        setConnections(apps)
        setRouting(repack.routing)
        setSession(activeSession)
        setEmailDraft(activeSession?.user.email ?? '')
        setSource(account.source)
      })
      .catch(() => { if (!cancelled) setError('Could not load your settings.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const patch = <K extends keyof AccountSettings>(key: K, value: Partial<AccountSettings[K]>) => {
    setSettings(prev => {
      if (!prev) return prev
      const section = { ...(prev[key] as object), ...(value as object) }
      return { ...prev, [key]: section } as AccountSettings
    })
  }

  const save = async () => {
    if (!settings) return
    setSaving(true)
    setError('')
    setNotice('')
    const savedTo = await saveAccountSettings(settings)
    if (routing) {
      const nextRouting = await saveRepackRouting({
        ...routing,
        activeWarehouseId: settings.shipping.warehouseId || routing.activeWarehouseId,
        storeBrand: settings.shipping.packingSlipBranding.trim() || routing.storeBrand,
      })
      if (savedTo === 'cloud' && nextRouting === 'local') {
        setError('Settings saved, but the 3PL hub could not sync. Check your Firestore connection.')
      }
    }
    apiService.auth.signIn({
      name: settings.profile.fullName || auth?.name || 'SafeDropship seller',
      email: session?.user.email ?? auth?.email ?? '',
      role: auth?.role ?? 'seller',
      company: settings.profile.brandName || undefined,
    })
    setSource(savedTo)
    setNotice(savedTo === 'cloud'
      ? 'Settings saved to your Firestore account.'
      : 'Settings saved in this browser — sign in to sync them to Firestore.')
    notify('Settings saved')
    setSaving(false)
  }

  const disconnect = async (app: AppDefinition) => {
    if (!window.confirm(`Disconnect ${app.name} from this workspace?`)) return
    setBusy(app.id)
    const next = await disconnectApp(app.id)
    setConnections(next)
    notify(`${app.name} disconnected`)
    setBusy('')
  }

  const sendEmailChange = async () => {
    if (!emailDraft.trim()) { setError('Enter the email address you want to use.'); return }
    setBusy('email')
    setError('')
    setNotice('')
    try {
      await updateAccountEmail(emailDraft.trim())
      setNotice('Confirmation sent by Firebase — open the link in that inbox to finish the change.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Firebase could not change the email address.')
    }
    setBusy('')
  }

  const sendReset = async () => {
    const email = session?.user.email
    if (!email) { setError('Sign in first so the reset link can reach the right inbox.'); return }
    setBusy('reset')
    setError('')
    setNotice('')
    try {
      await requestPasswordReset(email)
      setNotice(`Password reset link sent to ${email}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the password reset email.')
    }
    setBusy('')
  }

  const downloadExtension = () => {
    downloadBlob(zipTextFiles(EXTENSION_FILES), 'safedropship-chrome-extension.zip')
    notify('Extension downloaded — unzip it, then load it from chrome://extensions')
  }

  const logout = () => {
    apiService.auth.signOut()
    void signOutUser()
    navigate('/')
  }

  if (loading || !settings) {
    return (
      <div className="glass-card rounded-xl p-8 flex items-center gap-2 text-sm text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading your account settings…
      </div>
    )
  }

  const connectedStores = connections.filter(item => item.kind === 'store')
  const amazonStores = STORE_APPS.filter(item => item.id.startsWith('amazon-'))
  const amazonConnection = connections.find(item => item.appId === 'amazon-us')
  const atStoreLimit = plan.maxStores !== null && connectedStores.length >= plan.maxStores
  const repackUnlocked = planAllows(planId, 'repackRouting')
  const brandingUnlocked = planAllows(planId, 'brandingSlip')
  const aiPricingUnlocked = planAllows(planId, 'aiPricing')
  const autoFulfillUnlocked = planAllows(planId, 'autoFulfillment')
  const sourceLabel = source === 'cloud' ? 'Synced from Firestore' : source === 'local' ? 'Saved in this browser' : 'Not saved yet'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Cog className="w-6 h-6 text-maroon-500" /> Settings</h1>
          <p className="text-sm text-slate-400 mt-1">Account, stores, pricing, 3PL routing, automation and billing — saved per user in Firebase.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-[10px] font-semibold ${source === 'cloud' ? 'text-emerald-400' : 'text-slate-500'}`}>{sourceLabel}</span>
          <button onClick={() => { void save() }} disabled={saving} className="px-4 py-2.5 rounded-lg maroon-btn text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>

      {(notice || error) && (
        <div className={`rounded-lg px-3 py-2.5 text-[11px] border ${error ? 'bg-red-500/10 border-red-500/30 text-red-300' : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'} flex items-start gap-2`}>
          {error ? <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /> : <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />}
          {error || notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {TABS.map(item => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`px-3 py-2 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 transition ${tab === item.id ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300 hover:text-white'}`}
            >
              <Icon className="w-3.5 h-3.5" /> {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'account' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card icon={User} title="Account & profile" desc="Shown on blind labels, packing slips and your workspace header.">
            <Field label="Full name">
              <input value={settings.profile.fullName} onChange={e => patch('profile', { fullName: e.target.value })} placeholder="Jordan Miller" className={inputCls} />
            </Field>
            <Field label="Store / brand name">
              <input value={settings.profile.brandName} onChange={e => patch('profile', { brandName: e.target.value })} placeholder="Miller Goods Co." className={inputCls} />
            </Field>
            <Field label="Phone">
              <input value={settings.profile.phone} onChange={e => patch('profile', { phone: e.target.value })} placeholder="+1 614 555 0182" className={inputCls} />
            </Field>
          </Card>

          <Card icon={Mail} title="Email & security" desc={`Signed in as ${session?.user.email ?? 'guest'}.`}>
            <Field label="Account email" hint="Firebase sends a confirmation link">
              <div className="flex gap-2">
                <input value={emailDraft} onChange={e => setEmailDraft(e.target.value)} placeholder="you@store.com" className={inputCls} />
                <button onClick={() => { void sendEmailChange() }} disabled={busy === 'email'} className="px-3 py-2.5 rounded-lg border border-glassborder text-[11px] font-semibold hover:bg-white/5 disabled:opacity-60 whitespace-nowrap">
                  {busy === 'email' ? 'Sending…' : 'Change'}
                </button>
              </div>
            </Field>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => { void sendReset() }} disabled={busy === 'reset'} className="px-3 py-2 rounded-lg border border-slateblue-500/40 bg-slateblue-600/15 text-slateblue-500 text-[11px] font-semibold hover:bg-slateblue-600/25 disabled:opacity-60">
                {busy === 'reset' ? 'Sending reset…' : 'Send password reset link'}
              </button>
              <button onClick={logout} className="ml-auto px-3 py-2 rounded-lg border border-red-500/40 text-red-300 text-[11px] font-semibold hover:bg-red-500/10 flex items-center gap-1.5">
                <LogOut className="w-3.5 h-3.5" /> Log out
              </button>
            </div>
            <Toggle
              label="Two-factor authentication"
              note="Saved to your profile. Enable multi-factor auth in Firebase Console → Authentication to enforce it at sign-in."
              checked={settings.profile.twoFactorEnabled}
              onChange={value => patch('profile', { twoFactorEnabled: value })}
            />
          </Card>
        </div>
      )}

      {tab === 'stores' && (
        <div className="space-y-4">
          <div className={`rounded-xl border p-4 text-[11px] flex flex-wrap items-center gap-2 ${atStoreLimit ? 'border-amber-500/40 bg-amber-500/10 text-amber-200' : 'border-glassborder bg-navy-900/50 text-slate-300'}`}>
            <Store className="w-4 h-4" />
            <span>{connectedStores.length} of {plan.maxStores === null ? 'unlimited' : plan.maxStores} stores connected on the {plan.name} plan.</span>
            {atStoreLimit && (
              <button onClick={() => requestUpgrade(`The ${plan.name} plan allows ${plan.maxStores} store${plan.maxStores === 1 ? '' : 's'}. Upgrade to connect more marketplaces.`)} className="ml-auto px-3 py-1.5 rounded-lg maroon-btn text-white text-[10px] font-bold">
                Upgrade for more stores
              </button>
            )}
            <button onClick={onOpenApps} className="px-3 py-1.5 rounded-lg border border-glassborder text-[10px] font-bold hover:bg-white/5">Manage in Apps</button>
          </div>

          <Card icon={Store} title="Marketplace stores" desc="Stores connect with one tap of the provider's own approval screen — no credentials to paste. Disconnect a channel to stop its sync.">
            <div className="grid sm:grid-cols-2 gap-2">
              {STORE_APPS.map(app => {
                const connection = connections.find(item => item.appId === app.id)
                return (
                  <div key={app.id} className={`rounded-lg border p-3 ${connection ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-glassborder bg-navy-900/40'}`}>
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {app.name}
                      <span className="ml-auto text-[9px] font-normal text-slate-500">{app.region}</span>
                    </div>
                    <div className={`text-[10px] mt-1 ${connection ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {connection ? `Connected · ${connection.account}` : 'Not connected'}
                    </div>
                    {connection ? (
                      <button onClick={() => { void disconnect(app) }} disabled={busy === app.id} className="mt-2 w-full py-1.5 rounded-lg border border-red-500/40 text-red-300 text-[10px] font-bold hover:bg-red-500/10 disabled:opacity-50">
                        {busy === app.id ? 'Disconnecting…' : 'Disconnect'}
                      </button>
                    ) : (
                      <button onClick={onOpenApps} className="mt-2 w-full py-1.5 rounded-lg border border-glassborder text-slate-300 text-[10px] font-bold hover:bg-white/5">Connect in Apps</button>
                    )}
                  </div>
                )
              })}
            </div>
          </Card>

          <Card icon={Building2} title="Supplier feeds" desc="AliExpress, 1688, CJ, Alibaba and DSers are connected on SafeDropship's side.">
            <div className="grid sm:grid-cols-3 gap-2">
              {SUPPLIER_APPS.map(app => (
                <div key={app.id} className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3">
                  <div className="text-xs font-semibold">{app.name}</div>
                  <div className="text-[10px] mt-1 text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Active · no setup needed
                  </div>
                </div>
              ))}
            </div>
            <div className="text-[10px] text-slate-500">No supplier keys exist in this workspace — the feeds run on SafeDropship's own server credentials.</div>
          </Card>

          <Card icon={Store} title="Amazon store · 1-click OAuth" desc="Connect amazon.com through Amazon's own approval screen — there is nothing to paste and no token form.">
            <div className={`rounded-lg border p-3 text-[11px] flex flex-wrap items-center gap-2 ${amazonConnection ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-glassborder bg-navy-900/50 text-slate-300'}`}>
              <CheckCircle2 className={`w-3.5 h-3.5 ${amazonConnection ? 'text-emerald-400' : 'text-slate-500'}`} />
              {amazonConnection
                ? `Amazon US connected as ${amazonConnection.account} — orders and FBA shipments sync automatically.`
                : 'No Amazon store connected yet. The approval screen takes one click and no keys.'}
              <button onClick={onOpenApps} className="ml-auto px-3 py-1.5 rounded-lg maroon-btn text-white text-[10px] font-bold">
                {amazonConnection ? 'Manage in Apps' : 'Connect Amazon'}
              </button>
            </div>
            <div className="grid sm:grid-cols-3 gap-2">
              {amazonStores.map(app => {
                const connection = connections.find(item => item.appId === app.id)
                return (
                  <div key={app.id} className={`rounded-lg border p-2.5 ${connection ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-glassborder bg-navy-900/40'}`}>
                    <div className="text-[11px] font-semibold">{app.name}</div>
                    <div className={`text-[10px] mt-0.5 ${connection ? 'text-emerald-400' : 'text-slate-500'}`}>
                      {connection ? 'OAuth connected' : 'Not connected'}
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>
        </div>
      )}

      {tab === 'pricing' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card icon={Tag} title="Global pricing & profit rules" desc="Applied to every new listing and automated price sync.">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Global markup %">
                <input type="number" min={0} max={1000} value={settings.pricing.globalMarkupPct} onChange={e => patch('pricing', { globalMarkupPct: Number(e.target.value) })} className={inputCls} />
              </Field>
              <Field label="Minimum profit margin %">
                <input type="number" min={0} max={95} value={settings.pricing.minMarginPct} onChange={e => patch('pricing', { minMarginPct: Number(e.target.value) })} className={inputCls} />
              </Field>
              <Field label="Auto-rounding">
                <select value={settings.pricing.rounding} onChange={e => patch('pricing', { rounding: e.target.value === '.95' ? '.95' : '.99' })} className={inputCls}>
                  <option value=".99" className="bg-navy-900">Round to .99</option>
                  <option value=".95" className="bg-navy-900">Round to .95</option>
                </select>
              </Field>
              <Field label="Tax / VAT %">
                <input type="number" min={0} max={50} step={0.5} value={settings.pricing.taxPct} onChange={e => patch('pricing', { taxPct: Number(e.target.value) })} className={inputCls} />
              </Field>
              <Field label="Currency conversion">
                <select value={settings.pricing.currency} onChange={e => patch('pricing', { currency: e.target.value })} className={inputCls}>
                  {CURRENCIES.map(code => <option key={code} value={code} className="bg-navy-900">{code}</option>)}
                </select>
              </Field>
            </div>
          </Card>

          <Card icon={Sparkles} title="AI pricing rules" desc="Automatic re-pricing against competitor movement and supplier cost changes.">
            <div className={`rounded-lg border p-3 flex flex-wrap items-center gap-2 ${aiPricingUnlocked ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-glassborder bg-navy-900/50'}`}>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                {aiPricingUnlocked ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Lock className="w-3.5 h-3.5 text-slate-500" />}
                {aiPricingUnlocked ? 'AI pricing enabled' : 'AI pricing locked'}
              </div>
              <span className="text-[10px] text-slate-400">Available from Premium.</span>
              {!aiPricingUnlocked && (
                <button onClick={() => requestUpgrade(undefined, 'aiPricing')} className="ml-auto px-3 py-1.5 rounded-lg maroon-btn text-white text-[10px] font-bold">Unlock AI pricing</button>
              )}
            </div>
            <div className="text-[10px] text-slate-500">Rules respect your minimum margin and rounding, so a price never drops below the protected margin.</div>
          </Card>
        </div>
      )}

      {tab === 'shipping' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card icon={Truck} title="3PL repack & shipping" desc="Defaults for every routed order and secondary blind label.">
            {!repackUnlocked && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] text-amber-200 flex flex-wrap items-center gap-2">
                <Lock className="w-3.5 h-3.5" /> 3PL repack routing is locked on the {plan.name} plan.
                <button onClick={() => requestUpgrade(undefined, 'repackRouting')} className="ml-auto px-2.5 py-1 rounded-lg maroon-btn text-white text-[10px] font-bold">Upgrade</button>
              </div>
            )}
            <Field label="Default 3PL warehouse">
              <select value={settings.shipping.warehouseId} onChange={e => patch('shipping', { warehouseId: e.target.value })} disabled={!repackUnlocked} className={inputCls}>
                <option value="" className="bg-navy-900">No default hub</option>
                {(routing?.warehouses ?? []).map(warehouse => (
                  <option key={warehouse.id} value={warehouse.id} className="bg-navy-900">{warehouse.name} · {warehouse.city} ({warehouse.hub})</option>
                ))}
              </select>
            </Field>
            <Toggle label="Blind plain-box repack" note="Supplier cartons are replaced with neutral, logo-free packaging at the hub." checked={settings.shipping.blindRepack} onChange={value => patch('shipping', { blindRepack: value })} />
            <Toggle label="Remove supplier invoice & inserts" note="No invoice, price sheet, QR code or promotional insert leaves the hub." checked={settings.shipping.removeInvoice} onChange={value => patch('shipping', { removeInvoice: value })} />
            <Field label="Custom packing slip branding" hint={brandingUnlocked ? 'Printed on the secondary blind label' : 'Premium plan and above'}>
              <div className="flex gap-2 items-center">
                <input
                  value={settings.shipping.packingSlipBranding}
                  onChange={e => patch('shipping', { packingSlipBranding: e.target.value })}
                  disabled={!brandingUnlocked}
                  placeholder="Miller Goods Co. · Packed with care"
                  className={inputCls}
                />
                {!brandingUnlocked && <Lock className="w-4 h-4 text-slate-500 shrink-0" />}
              </div>
            </Field>
            {!brandingUnlocked && (
              <button onClick={() => requestUpgrade(undefined, 'brandingSlip')} className="px-3 py-2 rounded-lg border border-maroon-600/40 text-maroon-400 text-[10px] font-bold hover:bg-maroon-700/20 w-fit">Unlock custom branding slip</button>
            )}
            <Field label="Default carrier">
              <select value={settings.shipping.carrier} onChange={e => patch('shipping', { carrier: e.target.value })} className={inputCls}>
                {CARRIERS.map(carrier => <option key={carrier} value={carrier} className="bg-navy-900">{carrier}</option>)}
              </select>
            </Field>
          </Card>

          <Card icon={Building2} title="Repack hubs" desc="Warehouses available to this account.">
            {(routing?.warehouses ?? []).length === 0 ? (
              <div className="text-[11px] text-slate-400">No repack hub yet. Add one from Orders → 3PL Warehouse Routing.</div>
            ) : (
              <div className="space-y-2">
                {(routing?.warehouses ?? []).map(warehouse => (
                  <div key={warehouse.id} className={`rounded-lg border p-3 ${settings.shipping.warehouseId === warehouse.id ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-glassborder bg-navy-900/40'}`}>
                    <div className="text-xs font-semibold flex items-center gap-1.5">{warehouse.name}<span className="ml-auto text-[9px] text-slate-500">{warehouse.hub}</span></div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{warehouse.city}, {warehouse.country}</div>
                  </div>
                ))}
              </div>
            )}
            <div className="text-[10px] text-slate-500">Plan allowance: {plan.max3plWarehouses === 999 ? 'unlimited' : plan.max3plWarehouses} warehouse{plan.max3plWarehouses === 1 ? '' : 's'}.</div>
          </Card>
        </div>
      )}

      {tab === 'automation' && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card icon={Zap} title="Product import" desc="Clean supplier data before anything reaches a marketplace.">
            <Toggle label="Strip supplier watermarks & brand names" note="Removes logos and factory names from titles, images and descriptions." checked={settings.automation.stripWatermarks} onChange={value => patch('automation', { stripWatermarks: value })} />
            <Field label="Prohibited keyword filter" hint="Comma separated">
              <textarea value={settings.automation.prohibitedKeywords} onChange={e => patch('automation', { prohibitedKeywords: e.target.value })} rows={3} className={`${inputCls} resize-y`} />
            </Field>
            <Toggle label="Auto-pause out-of-stock listings" note="Listings pause automatically when supplier stock drops below 5 units." checked={settings.automation.autoPauseOutOfStock} onChange={value => patch('automation', { autoPauseOutOfStock: value })} />
          </Card>

          <Card icon={Zap} title="Sync & fulfilment" desc="How often SafeDropship pulls orders, prices and stock.">
            <Field label="Auto-sync frequency">
              <select
                value={settings.automation.syncMinutes}
                onChange={event => {
                  const next = Number(event.target.value)
                  const option = SYNC_OPTIONS.find(item => item.value === next)
                  if (option && planRank(planId) < planRank(option.minPlan)) {
                    requestUpgrade(`${option.label} sync requires the ${planById(option.minPlan).name} plan or higher.`)
                    return
                  }
                  patch('automation', { syncMinutes: next })
                }}
                className={inputCls}
              >
                {SYNC_OPTIONS.map(option => {
                  const locked = planRank(planId) < planRank(option.minPlan)
                  return <option key={option.value} value={option.value} className="bg-navy-900">{option.label}{locked ? ` · ${planById(option.minPlan).name}+` : ''}</option>
                })}
              </select>
            </Field>
            <div className="text-[10px] text-slate-500">Your plan syncs {plan.autoSyncMinutes === null ? 'not at all — auto-sync is locked' : plan.autoSyncMinutes >= 60 ? `every ${plan.autoSyncMinutes / 60} hour${plan.autoSyncMinutes >= 120 ? 's' : ''}` : `every ${plan.autoSyncMinutes} minutes`}.</div>
            <Toggle
              label="Auto-order fulfilment"
              note="Paid supplier orders are placed automatically when an order lands."
              checked={settings.automation.autoFulfill}
              locked={!autoFulfillUnlocked}
              onLocked={() => requestUpgrade(undefined, 'autoFulfillment')}
              onChange={value => patch('automation', { autoFulfill: value })}
            />
          </Card>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <Card icon={CreditCard} title="Current plan" desc="Limits are enforced across stores, products, 3PL routing and automation.">
            <div className="flex flex-wrap items-center gap-3">
              <div>
                <div className="text-xl font-extrabold">{plan.name}</div>
                <div className="text-[11px] text-slate-400">${plan.price}/mo · {plan.seats} team seat{plan.seats === 1 ? '' : 's'}</div>
              </div>
              <button onClick={() => requestUpgrade('Compare all five plans and pick the limits that match your volume.')} className="ml-auto px-4 py-2.5 rounded-lg maroon-btn text-white text-xs font-bold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Upgrade plan
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-2 text-[11px]">
              <LimitRow label="Stores" used={connectedStores.length} limit={plan.maxStores} />
              <LimitRow label="Products" used={products.length} limit={plan.maxProducts} />
              <LimitRow label="Orders in workspace" used={orders.length} limit={plan.maxOrdersPerMonth} />
              <div className="flex justify-between rounded-lg bg-navy-900/50 border border-glassborder px-3 py-2">
                <span className="text-slate-400">Auto-sync</span>
                <span className="font-semibold">{plan.autoSyncMinutes === null ? 'Locked' : plan.autoSyncMinutes >= 60 ? `${plan.autoSyncMinutes / 60}h` : `${plan.autoSyncMinutes}m`}</span>
              </div>
            </div>
            <div className="text-[10px] text-slate-500">{planLimitLine(plan)}</div>
          </Card>

          <Card icon={Bell} title="Notifications" desc="Email alerts are sent to your account email.">
            <Toggle label="New order alerts" note="A summary email each time an order syncs from a connected store." checked={settings.notifications.orderEmails} onChange={value => patch('notifications', { orderEmails: value })} />
            <Toggle label="Low stock alerts" note="Sent when supplier stock drops below the zero-cancellation buffer." checked={settings.notifications.lowStockEmails} onChange={value => patch('notifications', { lowStockEmails: value })} />
          </Card>

          <Card icon={Puzzle} title="Chrome extension" desc="Adds a one-click “Import to SafeDropship” button to AliExpress, 1688, Alibaba, CJ Dropshipping and DSers product pages.">
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={downloadExtension} className="flex items-center gap-1.5 rounded-lg maroon-btn px-4 py-2.5 text-xs font-bold text-white">
                <Download className="w-3.5 h-3.5" /> Download extension (.zip)
              </button>
              <button onClick={() => navigate('/dashboard?section=extension')} className="flex items-center gap-1.5 rounded-lg border border-glassborder px-3 py-2.5 text-xs font-semibold hover:bg-white/5">
                <ExternalLink className="w-3.5 h-3.5" /> Install steps
              </button>
            </div>
            <div className="text-[10px] text-slate-500">Unzip it, then load it from chrome://extensions → Developer mode → Load unpacked. It reads only the active tab URL and never asks for a supplier API key.</div>
          </Card>
        </div>
      )}

      {tab === 'reviews' && <ReviewsModeration notify={notify} />}
    </div>
  )
}

function Card({ icon: Icon, title, desc, children }: { icon: LucideIcon; title: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="glass-card rounded-xl p-5 space-y-3">
      <div>
        <div className="font-semibold flex items-center gap-2"><Icon className="w-4 h-4 text-maroon-500" /> {title}</div>
        <p className="text-[11px] text-slate-400 mt-1">{desc}</p>
      </div>
      {children}
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-[10px] uppercase tracking-wide text-slate-500">
      {label}{hint && <span className="normal-case tracking-normal text-slate-600"> · {hint}</span>}
      <div className="mt-1">{children}</div>
    </label>
  )
}

function Toggle({
  label, note, checked, onChange, locked, onLocked,
}: {
  label: string
  note?: string
  checked: boolean
  onChange: (value: boolean) => void
  locked?: boolean
  onLocked?: () => void
}) {
  return (
    <div className={`flex items-start gap-3 rounded-lg border p-3 ${locked ? 'border-glassborder bg-navy-900/40' : 'border-glassborder bg-navy-900/50'}`}>
      <div className="flex-1">
        <div className="text-xs font-semibold flex items-center gap-1.5">{label}{locked && <Lock className="w-3 h-3 text-slate-500" />}</div>
        {note && <div className="text-[10.5px] text-slate-500 mt-0.5 leading-relaxed">{note}</div>}
      </div>
      <button
        type="button"
        onClick={() => (locked ? onLocked?.() : onChange(!checked))}
        aria-pressed={checked}
        aria-label={label}
        className={`relative w-11 h-6 rounded-full transition shrink-0 ${checked && !locked ? 'bg-emerald-500' : 'bg-slate-600'}`}
      >
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${checked && !locked ? 'left-5' : 'left-0.5'}`} />
      </button>
    </div>
  )
}

function LimitRow({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const atLimit = limit !== null && used >= limit
  return (
    <div className="flex justify-between rounded-lg bg-navy-900/50 border border-glassborder px-3 py-2">
      <span className="text-slate-400">{label}</span>
      <span className={`font-semibold ${atLimit ? 'text-amber-400' : ''}`}>{used} / {limit === null ? '∞' : limit.toLocaleString()}</span>
    </div>
  )
}
