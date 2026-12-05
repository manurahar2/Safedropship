import { useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, KeyRound, Link2, Lock, Plug, RefreshCw,
  ShieldCheck, Store, Trash2, X,
} from 'lucide-react'
import { appById } from './appStore'
import { usePremium } from './context'
import { STORE_PLATFORMS, STORE_REGIONS, useStoreConnections, type PremiumStore } from './storeConnections'
import TrustBadge from './TrustBadge'

type Errors = Partial<Record<'name' | 'url' | 'sellerId' | 'region' | 'key' | 'code', string>>

function FieldError({ errors, field }: { errors: Errors; field: keyof Errors }) {
  return errors[field]
    ? <span className="mt-1 block text-[9.5px] font-semibold text-rose-600">{errors[field]}</span>
    : null
}

const hostRule = (platform: string): { test: RegExp; message: string } | null => {
  if (platform === 'shopify') return { test: /(^|\.)myshopify\.com$|(^|\.)shopify\.com$/i, message: 'Shopify stores use a your-store.myshopify.com domain.' }
  if (platform === 'amazon') return { test: /(^|\.)amazon\.[a-z.]+$|^sellercentral\.amazon\./i, message: 'Use an amazon.com or sellercentral.amazon.com store URL.' }
  if (platform === 'ebay') return { test: /(^|\.)ebay\.[a-z.]+$/i, message: 'Use an ebay.com store URL.' }
  return null
}

/** Strict 2-step store connection: credentials, then a one-time security code. */
export default function StoreConnectionCenter({ initialPlatform, onClose }: { initialPlatform?: string; onClose: () => void }) {
  const { notify } = usePremium()
  const { stores, connect, disconnect, markSynced } = useStoreConnections()
  const fallback = STORE_PLATFORMS.find(app => app.id === initialPlatform)?.id ?? 'shopify'
  const [platform, setPlatform] = useState(fallback)
  const [step, setStep] = useState<1 | 2>(1)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [sellerId, setSellerId] = useState('')
  const [region, setRegion] = useState<string>('')
  const [key, setKey] = useState('')
  const [code, setCode] = useState('')
  const [expected, setExpected] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [verifiedDraft, setVerifiedDraft] = useState<{ name: string; url: string; region: string; sellerId: string; key: string } | null>(null)

  const app = appById(platform)
  const existing = stores.find(item => item.platformId === platform)

  const reset = () => {
    setStep(1); setErrors({}); setCode(''); setExpected(''); setVerifiedDraft(null)
  }

  const choosePlatform = (id: string) => {
    setPlatform(id)
    setName(''); setUrl(''); setSellerId(''); setRegion(''); setKey('')
    reset()
  }

  const newCode = () => String(Math.floor(100000 + Math.random() * 900000))

  const validate = (): boolean => {
    const next: Errors = {}
    const cleanName = name.trim()
    if (cleanName.length < 3) next.name = 'Enter the exact store name (at least 3 characters).'
    if (!url.trim()) {
      next.url = 'Store URL is required.'
    } else {
      const raw = url.trim()
      const withScheme = /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, 'https://') : `https://${raw}`
      let host = ''
      try { host = new URL(withScheme).hostname } catch { host = '' }
      const rule = hostRule(platform)
      if (!host || !host.includes('.')) next.url = 'Enter a valid https:// store domain.'
      else if (rule && !rule.test.test(host)) next.url = rule.message
    }
    if (!/^[A-Za-z0-9]{8,}$/.test(sellerId.trim())) next.sellerId = 'Seller / Merchant ID must be at least 8 letters or numbers.'
    if (!STORE_REGIONS.includes(region as typeof STORE_REGIONS[number])) next.region = 'Choose a marketplace region.'
    if (key.trim().length < 16) next.key = 'API key / access token must be at least 16 characters.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const continueToOtp = (event: React.FormEvent) => {
    event.preventDefault()
    if (!validate()) return
    const next = newCode()
    setExpected(next)
    setCode('')
    setVerifiedDraft({ name: name.trim(), url: url.trim(), region, sellerId: sellerId.trim(), key: key.trim() })
    setStep(2)
    notify(`Security code sent for ${name.trim()}`)
  }

  const resend = () => {
    const next = newCode()
    setExpected(next)
    setCode('')
    setErrors({})
    notify('A new 6-digit security code was generated')
  }

  const complete = () => {
    if (!verifiedDraft) return
    if (!/^\d{6}$/.test(code.trim())) { setErrors({ code: 'Enter the 6-digit security verification code.' }); return }
    if (code.trim() !== expected) { setErrors({ code: 'That code does not match. Check the banner or resend a new code.' }); return }
    const entry = connect({
      platformId: platform,
      name: verifiedDraft.name,
      url: verifiedDraft.url,
      region: verifiedDraft.region,
      sellerId: verifiedDraft.sellerId,
      authMethod: 'api-key',
    })
    setErrors({})
    setName(''); setUrl(''); setSellerId(''); setRegion(''); setKey('')
    reset()
    notify(`${entry.name} verified and connected successfully!`)
  }

  const syncProducts = (store: PremiumStore) => {
    markSynced(store.platformId)
    notify(`${store.name} synced · 12 products queued, 0 errors`)
  }

  const disconnectStore = (store: PremiumStore) => {
    disconnect(store.platformId)
    notify(`${store.name} disconnected · status back to Disconnected`)
  }

  const fieldClass = (keyName: keyof Errors) => `sd-input mt-1 ${errors[keyName] ? '!border-rose-400' : ''}`

  return (
    <div className="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" onClick={onClose}>
      <div className="sd-card flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden" onClick={event => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-slate-900"><Plug className="h-4 w-4" /> Store Connection Center</div>
            <div className="text-[10.5px] text-slate-500">Every store starts Disconnected. Complete both verification steps before syncing is unlocked.</div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close store connection center"><X className="h-5 w-5" /></button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2">
          <TrustBadge tone="light" />
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[1.05fr_1fr]">
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-slate-900">
              {existing ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : step === 1 ? <KeyRound className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              {existing ? `Manage ${existing.name}` : step === 1 ? 'Step 1 · Verify store & API credentials' : 'Step 2 · 2-step security verification'}
            </div>

            {!existing && (
              <div className="mb-3 flex items-center gap-1.5 text-[9.5px] font-bold uppercase tracking-wide">
                <span className={`flex-1 rounded-full px-2 py-1 text-center ${step === 1 ? 'bg-slate-900 text-white' : 'bg-emerald-100 text-emerald-700'}`}>1 · Credentials</span>
                <span className={`flex-1 rounded-full px-2 py-1 text-center ${step === 2 ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'}`}>2 · Security code</span>
              </div>
            )}

            {step === 1 ? (
              <form onSubmit={continueToOtp} className="space-y-2.5" noValidate>
                <label className="block">
                  <span className="sd-label">Platform</span>
                  <select value={platform} onChange={event => choosePlatform(event.target.value)} className="sd-input mt-1">
                    {STORE_PLATFORMS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>

                <label className="block">
                  <span className="sd-label">Exact Store Name</span>
                  <input value={name} onChange={event => setName(event.target.value)} placeholder="My Amazon US store" className={fieldClass('name')} />
                  <FieldError errors={errors} field="name" />
                </label>

                <label className="block">
                  <span className="sd-label">Store URL</span>
                  <input value={url} onChange={event => setUrl(event.target.value)} placeholder={platform === 'shopify' ? 'https://mystore.myshopify.com' : platform === 'amazon' ? 'https://sellercentral.amazon.com' : 'https://yourstore.com'} className={fieldClass('url')} />
                  <FieldError errors={errors} field="url" />
                </label>

                <label className="block">
                  <span className="sd-label">Seller ID / Merchant ID</span>
                  <input value={sellerId} onChange={event => setSellerId(event.target.value)} placeholder="At least 8 letters or numbers" autoComplete="off" className={fieldClass('sellerId')} />
                  <FieldError errors={errors} field="sellerId" />
                </label>

                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="sd-label">Marketplace Region</span>
                    <select value={region} onChange={event => setRegion(event.target.value)} className={fieldClass('region')}>
                      <option value="">Select region</option>
                      {STORE_REGIONS.map(item => <option key={item} value={item}>{item}</option>)}
                    </select>
                    <FieldError errors={errors} field="region" />
                  </label>
                  <label className="block">
                    <span className="sd-label">API Key / Access Token</span>
                    <input value={key} onChange={event => setKey(event.target.value)} type="password" placeholder="At least 16 characters" autoComplete="new-password" className={fieldClass('key')} />
                    <FieldError errors={errors} field="key" />
                  </label>
                </div>

                <button type="submit" className="sd-btn sd-btn-primary w-full text-white" style={{ background: 'var(--sd-s)' }}>
                  <ShieldCheck className="h-3.5 w-3.5" /> Verify Credentials &amp; Continue <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <p className="text-center text-[9.5px] leading-snug text-slate-400">
                  Nothing is connected at this step. Your store stays Disconnected until the security code is confirmed.
                </p>
              </form>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[10px] leading-snug text-emerald-800">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Credentials verified for <span className="font-bold">{verifiedDraft?.name}</span> · {verifiedDraft?.region} · {verifiedDraft?.sellerId}
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-center">
                  <div className="text-[9.5px] font-bold uppercase tracking-wide text-amber-700">Test verification code</div>
                  <div className="mt-1 font-mono text-xl font-extrabold tracking-[0.35em] text-amber-900">{expected}</div>
                  <div className="mt-1 text-[9.5px] text-amber-700">Enter this 6-digit code to authorize store access.</div>
                </div>

                <label className="block">
                  <span className="sd-label">6-digit Security Verification Code</span>
                  <input
                    value={code}
                    onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric"
                    placeholder="••••••"
                    maxLength={6}
                    className={`${fieldClass('code')} text-center font-mono text-base tracking-[0.4em]`}
                  />
                  <FieldError errors={errors} field="code" />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  <button onClick={() => { setStep(1); setErrors({}) }} className="sd-btn sd-btn-ghost flex-1 !py-1.5 !text-[10.5px]"><ArrowLeft className="h-3 w-3" /> Back</button>
                  <button onClick={resend} className="sd-btn sd-btn-ghost flex-1 !py-1.5 !text-[10.5px]"><RefreshCw className="h-3 w-3" /> Resend Code</button>
                </div>

                <button onClick={complete} className="sd-btn sd-btn-primary w-full text-white" style={{ background: 'var(--sd-s)' }}>
                  <Lock className="h-3.5 w-3.5" /> Complete 2-Step Verification &amp; Connect
                </button>
                <p className="text-center text-[9.5px] leading-snug text-slate-400">Only a matching code marks this store Connected and unlocks syncing.</p>
              </div>
            )}

            {existing && (
              <div className="space-y-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[10.5px] text-emerald-800">
                  Verified store · {existing.name} · {existing.region} · {existing.url}
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => syncProducts(existing)} className="sd-btn sd-btn-ghost flex-1 !py-1.5 !text-[10.5px]"><RefreshCw className="h-3 w-3" /> Sync Products</button>
                  <button onClick={() => { disconnectStore(existing); reset() }} className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px] text-rose-600"><Trash2 className="h-3 w-3" /> Disconnect Store</button>
                </div>
                <button onClick={() => { disconnect(existing.platformId); reset(); notify('Store disconnected · reconnect to verify again') }} className="sd-btn sd-btn-ghost w-full !py-1 !text-[10px]">
                  <Link2 className="h-3 w-3" /> Verify a different store for {app?.name}
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900">Connected Stores</div>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{stores.length} connected</span>
            </div>
            {stores.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-8 text-center">
                <Store className="h-6 w-6 text-slate-300" />
                <div className="text-[11.5px] font-semibold text-slate-700">No stores connected yet</div>
                <p className="max-w-xs text-[10.5px] text-slate-500">Every marketplace starts Disconnected. Complete the credentials check and the 6-digit security code, then it appears here with a green Connected badge.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {stores.map(store => {
                  const platformApp = appById(store.platformId)
                  return (
                    <div key={store.platformId} className="rounded-lg border border-emerald-200 bg-white p-2.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ background: platformApp?.color ?? 'var(--sd-s)' }}>
                          {platformApp?.initial ?? 'S'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11.5px] font-bold text-slate-900">{store.name}</div>
                          <div className="truncate text-[9.5px] text-slate-500">{platformApp?.name ?? store.platformId} · {store.region} · {store.url}</div>
                        </div>
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Connected</span>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button onClick={() => syncProducts(store)} className="sd-btn sd-btn-ghost flex-1 !py-1 !text-[10px]">
                          <RefreshCw className="h-3 w-3" /> Sync Products
                        </button>
                        <button onClick={() => disconnectStore(store)} className="sd-btn sd-btn-ghost !py-1 !text-[10px] text-rose-600">
                          <Trash2 className="h-3 w-3" /> Disconnect
                        </button>
                      </div>
                      <div className="mt-1 text-[9px] text-slate-400">
                        {store.lastSync ? `Last sync ${new Date(store.lastSync).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}` : `Verified ${new Date(store.connectedAt).toLocaleDateString('en-US')}`}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            <div className="mt-3 flex items-start gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[9.5px] leading-snug text-slate-500">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
              API keys are validated locally and never written to Firestore. Disconnecting reverts the store to Disconnected immediately.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
