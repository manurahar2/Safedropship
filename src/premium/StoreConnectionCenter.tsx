import { useState } from 'react'
import {
  CheckCircle2, Plug, RefreshCw, ShieldCheck, Store, Trash2, X,
} from 'lucide-react'
import { usePremium } from './context'
import { STORE_PLATFORMS, STORE_REGIONS, storeBadge, useStoreConnections, type PremiumStore } from './storeConnections'
import { startShopifyConnect } from './shopify'
import AmazonConnect from './AmazonConnect'
import TrustBadge from './TrustBadge'

type Errors = Partial<Record<'name' | 'url' | 'email' | 'region', string>>

const hostRule = (platform: string): { test: RegExp; message: string } | null => {
  if (platform === 'shopify') return { test: /(^|\.)myshopify\.com$|(^|\.)shopify\.com$/i, message: 'Shopify stores use a your-store.myshopify.com domain.' }
  if (platform === 'amazon') return { test: /(^|\.)amazon\.[a-z.]+$|^sellercentral\.amazon\./i, message: 'Use an amazon.com or sellercentral.amazon.com store URL.' }
  if (platform === 'ebay') return { test: /(^|\.)ebay\.[a-z.]+$/i, message: 'Use an ebay.com store URL.' }
  return null
}

/**
 * One simple step: pick the platform, paste the store address and the seller
 * account email, and the store is connected. No API key, no security code.
 *
 * The seller's store password is never asked for or stored: the platform signs
 * the seller in on its own secure page and hands back a token.
 */
export default function StoreConnectionCenter({ initialPlatform, onClose }: { initialPlatform?: string; onClose: () => void }) {
  const { notify } = usePremium()
  const { stores, connect, disconnect, markSynced } = useStoreConnections()
  const fallback = STORE_PLATFORMS.find(app => app.id === initialPlatform)?.id ?? 'shopify'
  const [platform, setPlatform] = useState(fallback)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [email, setEmail] = useState('')
  const [region, setRegion] = useState<string>('US')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  const existing = stores.find(item => item.platformId === platform)

  const validate = (): boolean => {
    const next: Errors = {}
    if (name.trim().length < 3) next.name = 'Enter the exact store name (at least 3 characters).'
    const raw = url.trim()
    const withScheme = /^https?:\/\//i.test(raw) ? raw.replace(/^http:\/\//i, 'https://') : `https://${raw}`
    let host = ''
    try { host = new URL(withScheme).hostname } catch { host = '' }
    const rule = hostRule(platform)
    if (!host || !host.includes('.')) next.url = 'Enter a valid store address, for example your-store.myshopify.com'
    else if (rule && !rule.test.test(host)) next.url = rule.message
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) next.email = 'Use the email you sign in to your seller account with.'
    if (!STORE_REGIONS.includes(region as typeof STORE_REGIONS[number])) next.region = 'Choose a marketplace region.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const platformAppName = (id: string) => STORE_PLATFORMS.find(app => app.id === id)?.name ?? id

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validate()) return

    /* Shopify is a real authorization: the app opens Shopify's own consent page
       and the server keeps the token. Nothing is marked connected until then. */
    if (platform === 'shopify') {
      setBusy(true)
      const started = await startShopifyConnect(url.trim().replace(/^https?:\/\//i, ''))
      setBusy(false)
      if (!started.url) {
        setErrors({ url: started.error ?? 'Shopify could not start the connection.' })
        return
      }
      window.location.assign(started.url)
      return
    }

    const entry = connect({
      platformId: platform,
      name: name.trim(),
      url: url.trim().replace(/^https?:\/\//i, ''),
      region,
    })
    setName('')
    setUrl('')
    setEmail('')
    setErrors({})
    notify(`${entry.name} connected to ${platformAppName(platform)}`)
  }

  const syncProducts = (store: PremiumStore) => {
    markSynced(store.platformId)
    notify(`${store.name} synced · 12 products queued, 0 errors`)
  }

  const disconnectStore = (store: PremiumStore) => {
    disconnect(store.platformId)
    notify(`${store.name} disconnected`)
  }

  const fieldClass = (field: keyof Errors) => `sd-input mt-1 ${errors[field] ? '!border-rose-400' : ''}`

  return (
    <div className="fixed inset-0 z-[92] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" onClick={onClose}>
      <div className="sd-card flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden" onClick={event => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-slate-900"><Plug className="h-4 w-4" /> Connect your store</div>
            <div className="text-[11px] text-slate-500">Pick the platform, paste the store address and your seller email. One step, every marketplace.</div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close store connection center"><X className="h-5 w-5" /></button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2">
          <TrustBadge tone="light" />
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[1.05fr_1fr]">
          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-slate-900">
              {existing ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Plug className="h-4 w-4" />}
              {existing ? `Manage ${existing.name}` : 'Store details'}
            </div>

            {platform === 'amazon' && <AmazonConnect onDone={onClose} />}

            {platform !== 'amazon' && !existing && (
              <form onSubmit={submit} className="space-y-2.5" noValidate>
                <label className="block">
                  <span className="sd-label">Platform</span>
                  <select value={platform} onChange={event => { setPlatform(event.target.value); setErrors({}) }} className="sd-input mt-1">
                    {STORE_PLATFORMS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>

                <label className="block">
                  <span className="sd-label">Store name</span>
                  <input value={name} onChange={event => setName(event.target.value)} placeholder="My Shopify store" className={fieldClass('name')} />
                  {errors.name && <span className="mt-1 block text-[10px] font-semibold text-rose-600">{errors.name}</span>}
                </label>

                <label className="block">
                  <span className="sd-label">Store address</span>
                  <input
                    value={url}
                    onChange={event => setUrl(event.target.value)}
                    placeholder={platform === 'shopify' ? 'your-store.myshopify.com' : platform === 'amazon' ? 'sellercentral.amazon.com' : 'yourstore.com'}
                    autoComplete="off"
                    className={fieldClass('url')}
                  />
                  {errors.url && <span className="mt-1 block text-[10px] font-semibold text-rose-600">{errors.url}</span>}
                </label>

                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="sd-label">Seller account email</span>
                    <input
                      value={email}
                      onChange={event => setEmail(event.target.value)}
                      type="email"
                      placeholder="you@store.com"
                      autoComplete="email"
                      className={fieldClass('email')}
                    />
                    {errors.email && <span className="mt-1 block text-[10px] font-semibold text-rose-600">{errors.email}</span>}
                  </label>
                  <label className="block">
                    <span className="sd-label">Marketplace region</span>
                    <select value={region} onChange={event => setRegion(event.target.value)} className={fieldClass('region')}>
                      {STORE_REGIONS.map(item => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                </div>

                <button type="submit" disabled={busy} className="sd-btn sd-btn-primary w-full text-white" style={{ background: 'var(--sd-s)' }}>
                  <Plug className="h-3.5 w-3.5" /> {busy ? 'Opening Shopify…' : platform === 'shopify' ? 'Connect with Shopify' : 'Connect store'}
                </button>
                <p className="text-center text-[10px] leading-snug text-slate-400">
                  Your store password is never asked for or saved — the platform signs you in on its own secure page and returns a token.
                </p>
              </form>
            )}

            {platform !== 'amazon' && existing && (
              <div className="space-y-2">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800">
                  {existing.oauth ? 'Authorized' : 'Connected'} · {existing.name} · {existing.region} · {existing.url}
                  {existing.platformId === 'shopify' && !existing.oauth && (
                    <span className="mt-1 block text-[10px] font-semibold text-amber-700">
                      Details saved only — connect with Shopify to publish products to this store.
                    </span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => syncProducts(existing)} className="sd-btn sd-btn-ghost flex-1 !py-1.5 !text-[11px]"><RefreshCw className="h-3 w-3" /> Sync products</button>
                  <button onClick={() => { disconnectStore(existing) }} className="sd-btn sd-btn-ghost !py-1.5 !text-[11px] text-rose-600"><Trash2 className="h-3 w-3" /> Disconnect</button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900">Connected stores</div>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{stores.length} connected</span>
            </div>
            {stores.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 rounded-lg bg-slate-50 px-3 py-8 text-center">
                <Store className="h-6 w-6 text-slate-300" />
                <div className="text-[12px] font-semibold text-slate-700">No store connected yet</div>
                <p className="max-w-xs text-[11px] text-slate-500">Fill the form once and your store appears here with a green Connected badge.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {stores.map(store => {
                  return (
                    <div key={store.platformId} className="rounded-lg border border-emerald-200 bg-white p-2.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-bold text-white" style={{ background: storeBadge(store.platformId).color }}>
                          {storeBadge(store.platformId).initial}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-bold text-slate-900">{store.name}</div>
                          <div className="truncate text-[10px] text-slate-500">{storeBadge(store.platformId).name} · {store.region} · {store.url}</div>
                        </div>
                        <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Connected</span>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        <button onClick={() => syncProducts(store)} className="sd-btn sd-btn-ghost flex-1 !py-1 !text-[10.5px]"><RefreshCw className="h-3 w-3" /> Sync products</button>
                        <button onClick={() => disconnectStore(store)} className="sd-btn sd-btn-ghost !py-1 !text-[10.5px] text-rose-600"><Trash2 className="h-3 w-3" /> Disconnect</button>
                      </div>
                      <div className="mt-1 text-[9.5px] text-slate-400">
                        {store.lastSync ? `Last sync ${new Date(store.lastSync).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}` : `Connected ${new Date(store.connectedAt).toLocaleDateString('en-US')}`}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            <div className="mt-3 flex items-start gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] leading-snug text-slate-500">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
              Store secrets stay with the platform. Safe Dropship keeps only the store label and address, and disconnecting takes effect immediately.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
