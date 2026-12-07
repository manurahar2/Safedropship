import { useState } from 'react'
import { CheckCircle2, Lock, Loader2, Plug, ShieldCheck, Store, X } from 'lucide-react'
import { usePremium } from './context'
import { useStoreConnections } from './storeConnections'
import {
  AMAZON_MARKETPLACES, amazonPlatformId, demoPartnerId, marketplaceById, startAmazonConnect,
} from './amazon'

/**
 * 1-click Amazon store connection.
 *
 * The seller picks a marketplace and presses Connect Amazon. With SP-API keys on
 * the deployment, the server returns Amazon's own consent URL and Seller Central
 * asks for the login — the customer never types an API key or a secret here. On a
 * deployment without keys the same two steps are shown in a dialog that is
 * labelled as a demo, so the store can still be staged end to end.
 */
export default function AmazonConnect({ onDone }: { onDone?: () => void }) {
  const { notify } = usePremium()
  const { stores, connect, disconnect } = useStoreConnections()
  const [marketplace, setMarketplace] = useState<string>('us')
  const [busy, setBusy] = useState(false)
  const [demo, setDemo] = useState<{ reason: string; step: 'login' | 'authorize'; email: string; password: string } | null>(null)

  const meta = marketplaceById(marketplace)
  const platformId = amazonPlatformId(marketplace)
  const existing = stores.find(store => store.platformId === platformId)

  const start = async () => {
    setBusy(true)
    try {
      const started = await startAmazonConnect(marketplace)
      if (started.mode === 'oauth') {
        window.location.assign(started.url)
        return
      }
      setDemo({ reason: started.reason, step: 'login', email: '', password: '' })
    } finally {
      setBusy(false)
    }
  }

  const authorizeDemo = () => {
    if (!demo) return
    const partnerId = demoPartnerId(`${demo.email || 'seller'}@${meta.id}`)
    const entry = connect({
      platformId,
      name: meta.label,
      url: meta.host,
      region: meta.region,
      sellerId: partnerId,
      marketplace: meta.id.toUpperCase(),
      status: 'Connected',
      demo: true,
    })
    setDemo(null)
    notify(`${entry.name} connected in demo mode · seller ID ${partnerId}`)
    onDone?.()
  }

  return (
    <div className="sd-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3.5 py-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg text-[12px] font-extrabold text-white" style={{ background: '#E47911' }}>A</span>
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-bold text-slate-900">Connect Amazon in one click</div>
          <div className="text-[10px] leading-snug text-slate-500">
            Pick your marketplace, then sign in on Amazon Seller Central. No API key, no client secret, no password typed here.
          </div>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
          <ShieldCheck className="h-3 w-3" /> Official OAuth
        </span>
      </div>

      <div className="space-y-3 p-3.5">
        <div>
          <div className="sd-label mb-1.5">Marketplace</div>
          <div className="flex flex-wrap gap-1.5">
            {AMAZON_MARKETPLACES.map(item => {
              const active = item.id === meta.id
              const linked = stores.some(store => store.platformId === amazonPlatformId(item.id))
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMarketplace(item.id)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${active ? 'border-transparent text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                  style={active ? { background: '#E47911' } : undefined}
                  title={item.storefront}
                >
                  {item.label}
                  {linked && <CheckCircle2 className={`h-3 w-3 ${active ? 'text-white' : 'text-emerald-500'}`} />}
                </button>
              )
            })}
          </div>
        </div>

        {existing ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-800">
            <div className="flex flex-wrap items-center gap-1.5 font-bold">
              <CheckCircle2 className="h-3.5 w-3.5" /> {existing.status ?? 'Connected'} · {existing.name}
              {existing.demo && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">Demo connection</span>}
            </div>
            <div className="mt-0.5 text-[10px] text-emerald-700">
              Marketplace {existing.marketplace ?? meta.id.toUpperCase()} · Seller ID {existing.sellerId ?? '—'} · {existing.region}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => { disconnect(platformId); notify(`${existing.name} disconnected`) }} className="sd-btn sd-btn-ghost !py-1 !text-[10px] text-rose-600">Disconnect</button>
              <button type="button" onClick={() => void start()} disabled={busy} className="sd-btn sd-btn-ghost !py-1 !text-[10px]">
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plug className="h-3 w-3" />} Re-authorize
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => void start()}
              disabled={busy}
              className="sd-btn w-full !py-2.5 text-white"
              style={{ background: '#E47911' }}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />}
              {busy ? 'Opening Amazon…' : `Connect ${meta.label}`}
            </button>
            <div className="grid gap-1.5 sm:grid-cols-3">
              {[
                'Press Connect — you land on Amazon Seller Central.',
                'Sign in with your seller email and password there.',
                'Approve SafeDropship; the store appears here as Connected.',
              ].map((step, index) => (
                <div key={step} className="rounded-lg bg-slate-50 px-2 py-1.5 text-[9.5px] leading-snug text-slate-600">
                  <span className="mr-1 font-extrabold text-[color:var(--sd-s)]">{index + 1}.</span>{step}
                </div>
              ))}
            </div>
          </>
        )}

        <p className="flex items-start gap-1.5 text-[9.5px] leading-snug text-slate-500">
          <Lock className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
          Amazon keeps the login and the refresh token stays on the server — this account stores only the store name, marketplace and seller ID.
        </p>
      </div>

      {demo && (
        <div className="fixed inset-0 z-[97] flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm" onClick={() => setDemo(null)}>
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl" onClick={event => event.stopPropagation()}>
            <div className="flex items-center justify-between bg-[#232F3E] px-4 py-3 text-white">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-extrabold tracking-tight">amazon</span>
                <span className="text-[10px] font-semibold text-white/70">seller central</span>
              </div>
              <button type="button" onClick={() => setDemo(null)} className="rounded p-1 hover:bg-white/10" aria-label="Close Amazon sign-in"><X className="h-4 w-4" /></button>
            </div>

            <div className="bg-amber-50 px-4 py-2 text-[10px] font-semibold leading-snug text-amber-900">
              Demo mode — {demo.reason} No real Amazon account is contacted and no password is sent or saved.
            </div>

            {demo.step === 'login' ? (
              <form
                className="space-y-2.5 p-4"
                onSubmit={event => {
                  event.preventDefault()
                  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(demo.email.trim()) || demo.password.length < 6) {
                    notify('Use a seller email and at least 6 characters for the demo password')
                    return
                  }
                  setDemo({ ...demo, step: 'authorize' })
                }}
              >
                <div className="text-[15px] font-bold text-slate-900">Sign in</div>
                <label className="block">
                  <span className="sd-label">Email or mobile phone number</span>
                  <input
                    value={demo.email}
                    onChange={event => setDemo({ ...demo, email: event.target.value })}
                    type="email"
                    autoComplete="off"
                    placeholder="you@store.com"
                    className="sd-input mt-1"
                  />
                </label>
                <label className="block">
                  <span className="sd-label">Password</span>
                  <input
                    value={demo.password}
                    onChange={event => setDemo({ ...demo, password: event.target.value })}
                    type="password"
                    autoComplete="off"
                    placeholder="••••••••"
                    className="sd-input mt-1"
                  />
                </label>
                <button type="submit" className="w-full rounded-lg bg-[#FFD814] py-2 text-[12px] font-bold text-slate-900 hover:bg-[#F7CA00]">
                  Continue
                </button>
                <p className="text-[9.5px] leading-snug text-slate-500">
                  Demo credentials are checked in this dialog only — nothing is stored, sent or logged.
                </p>
              </form>
            ) : (
              <div className="space-y-3 p-4">
                <div className="text-[15px] font-bold text-slate-900">Authorize SafeDropship</div>
                <p className="text-[11px] leading-relaxed text-slate-600">
                  SafeDropship is requesting access to your <span className="font-bold">{meta.storefront}</span> seller account
                  ({meta.region}).
                </p>
                <ul className="space-y-1 rounded-lg bg-slate-50 p-2.5 text-[10.5px] text-slate-600">
                  {['Read your product catalogue and inventory', 'Create and update listings you import', 'Read orders so tracking can sync'].map(scope => (
                    <li key={scope} className="flex items-start gap-1.5"><CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />{scope}</li>
                  ))}
                </ul>
                <div className="flex gap-1.5">
                  <button type="button" onClick={() => setDemo({ ...demo, step: 'login' })} className="sd-btn sd-btn-ghost flex-1">Back</button>
                  <button type="button" onClick={authorizeDemo} className="sd-btn flex-1 text-white" style={{ background: '#E47911' }}>
                    <ShieldCheck className="h-3.5 w-3.5" /> Authorize
                  </button>
                </div>
                <p className="text-[9.5px] leading-snug text-slate-500">
                  Demo authorization: the store is saved to your account with a demo seller ID so the import and push flow can be tried end to end.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
