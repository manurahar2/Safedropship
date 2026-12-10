import { useState } from 'react'
import { CheckCircle2, Lock, Loader2, Plug, ShieldCheck, Store } from 'lucide-react'
import { usePremium } from './context'
import { useStoreConnections } from './storeConnections'
import { AMAZON_MARKETPLACES, amazonPlatformId, connectAmazon, marketplaceById } from './amazon'

/**
 * 1-click Amazon store connection.
 *
 * The seller picks a marketplace and presses Connect Amazon. SafeDropship then
 * asks its own backend to exchange the deployment's Amazon refresh token for an
 * LWA access token. A token Amazon accepts proves the credentials, so the store
 * is shown as Connected. This is a Private Developer app, so there is no consent
 * screen and no redirect, and no password or key is typed here.
 */
export default function AmazonConnect({ onDone }: { onDone?: () => void }) {
  const { notify } = usePremium()
  const { stores, connect, disconnect } = useStoreConnections()
  const [marketplace, setMarketplace] = useState<string>('us')
  const [busy, setBusy] = useState(false)

  const meta = marketplaceById(marketplace)
  const platformId = amazonPlatformId(marketplace)
  const existing = stores.find(store => store.platformId === platformId)

  const start = async () => {
    setBusy(true)
    try {
      const reply = await connectAmazon(marketplace)
      if (!reply.ok) {
        notify(`Amazon did not connect · ${reply.message}`)
        return
      }
      const entry = connect({
        platformId,
        name: meta.label,
        url: meta.host,
        region: meta.region,
        sellerId: reply.sellerId,
        marketplace: meta.id.toUpperCase(),
        status: 'Connected',
        oauth: true,
      })
      notify(reply.sellerIdConfigured
        ? `${entry.name} connected · Amazon accepted the token`
        : `${entry.name} connected · add AMAZON_SPAPI_SELLER_ID to push listings`)
      onDone?.()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sd-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3.5 py-2.5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg text-[12px] font-extrabold text-white" style={{ background: '#E47911' }}>A</span>
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-bold text-slate-900">Connect Amazon in one click</div>
          <div className="text-[10px] leading-snug text-slate-500">
            Pick your marketplace, then press Connect. SafeDropship checks the Amazon token on its own server. No password, no API key, no redirect.
          </div>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
          <ShieldCheck className="h-3 w-3" /> Private app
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
            </div>
            <div className="mt-0.5 text-[10px] text-emerald-700">
              Marketplace {existing.marketplace ?? meta.id.toUpperCase()} · Seller ID {existing.sellerId || 'not set'} · {existing.region}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => { disconnect(platformId); notify(`${existing.name} disconnected`) }} className="sd-btn sd-btn-ghost !py-1 !text-[10px] text-rose-600">Disconnect</button>
              <button type="button" onClick={() => void start()} disabled={busy} className="sd-btn sd-btn-ghost !py-1 !text-[10px]">
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plug className="h-3 w-3" />} Check again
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
              {busy ? 'Checking Amazon…' : `Connect ${meta.label}`}
            </button>
            <div className="grid gap-1.5 sm:grid-cols-3">
              {[
                'Press Connect. Your browser stays on this page.',
                'SafeDropship asks Amazon for an access token on its server.',
                'Amazon accepts the token and the store shows Connected.',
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
          The Amazon token stays in the server environment. This account stores only the store name, marketplace and seller ID.
        </p>
      </div>
    </div>
  )
}
