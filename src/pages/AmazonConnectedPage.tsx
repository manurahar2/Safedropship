import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle, ArrowRight, CheckCircle2, Copy, ExternalLink, Loader2, ShieldCheck, Store, Truck,
} from 'lucide-react'
import { AMAZON_MARKETPLACES, marketplaceById } from '../premium/amazon'
import { amazonReturned, useStoreConnections } from '../premium/storeConnections'
import { getValidSession } from '../data/authService'

/**
 * The page Seller Central sends the seller back to.
 *
 * Connecting a store used to drop the browser on the dashboard, where the answer
 * was a three-second toast — and if anything failed on the way back the seller saw
 * a blank screen with no idea what happened. This page answers one question in
 * plain words on its own address: did the store connect, and what do I do now.
 *
 * It is deliberately outside RequireAuth: an expired session must still see the
 * result instead of being bounced to a login card.
 */
export default function AmazonConnectedPage() {
  const { stores, disconnect } = useStoreConnections()
  const [checking, setChecking] = useState(true)
  const [signedIn, setSignedIn] = useState(false)
  const [copied, setCopied] = useState(false)

  /* The return below tells us whether this browser still holds a session. */
  useEffect(() => {
    let cancelled = false
    getValidSession()
      .then(session => { if (!cancelled) setSignedIn(Boolean(session)) })
      .catch(() => { if (!cancelled) setSignedIn(false) })
      .finally(() => { if (!cancelled) setChecking(false) })
    return () => { cancelled = true }
  }, [])

  const returned = amazonReturned
  const amazonStores = stores.filter(store => store.platformId.startsWith('amazon-'))
  const connected = returned?.status === 'connected' || (!returned && amazonStores.length > 0)
  const failed = Boolean(returned && returned.status !== 'connected')
  const meta = returned ? marketplaceById(returned.marketplace) : amazonStores[0] ? marketplaceById(amazonStores[0].platformId.replace('amazon-', '')) : null
  const sellerId = returned?.sellingPartnerId || amazonStores[0]?.sellerId || ''
  const storeName = meta?.label ?? 'Amazon'

  const copySellerId = async () => {
    try {
      await navigator.clipboard.writeText(sellerId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch { /* clipboard blocked: the id is on screen anyway */ }
  }

  return (
    <div className="min-h-screen bg-[#F5F6F8] px-3 py-6 text-slate-900 sm:py-10">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-4 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg text-[13px] font-black text-white" style={{ background: 'var(--sd-s, #B91C1C)' }}>S</span>
          <span className="text-[15px] font-extrabold tracking-tight">SafeDropship</span>
          <span className="ml-auto rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-slate-500 shadow-sm">Amazon connection</span>
        </header>

        {checking && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[12px] font-semibold text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking the result of your Amazon connection…
          </div>
        )}

        {!checking && connected && (
          <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-emerald-100 bg-emerald-50 px-4 py-4 sm:px-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold leading-tight text-emerald-900 sm:text-xl">Amazon connected</h1>
                <p className="mt-0.5 text-[11.5px] leading-snug text-emerald-800">
                  {storeName} is now linked to your SafeDropship account. Products can be published to it.
                </p>
              </div>
            </div>

            <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
              <Row label="Store" value={storeName} />
              <Row label="Marketplace" value={meta ? `${meta.storefront} · ${meta.region}` : 'Amazon'} />
              <Row label="Seller ID" value={sellerId || 'Reported by Amazon'} />
              <Row label="Status" value="Connected · authorized by Amazon" tone="emerald" />
            </div>

            {sellerId && (
              <div className="px-4 pb-3 sm:px-5">
                <button
                  type="button"
                  onClick={() => void copySellerId()}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                >
                  <Copy className="h-3 w-3" /> {copied ? 'Seller ID copied' : 'Copy seller ID'}
                </button>
              </div>
            )}

            <div className="mx-4 mb-4 rounded-xl bg-slate-50 px-3.5 py-3 sm:mx-5">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500">What happens now</div>
              <ol className="mt-2 space-y-2">
                {[
                  { icon: Store, text: 'Your store is saved to this account — it appears under Stores and in the Amazon app page.' },
                  { icon: Truck, text: 'Import a product from the supplier catalogue, then push it to Amazon from Import List.' },
                  { icon: ShieldCheck, text: 'Amazon keeps the login. This account stores only the store name, marketplace and seller ID.' },
                ].map((step, index) => {
                  const Icon = step.icon
                  return (
                    <li key={step.text} className="flex items-start gap-2 text-[11.5px] leading-snug text-slate-600">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white text-[10px] font-extrabold text-slate-500 shadow-sm">{index + 1}</span>
                      <Icon className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 text-emerald-500 sm:block" />
                      <span>{step.text}</span>
                    </li>
                  )
                })}
              </ol>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3.5 sm:px-5">
              <Link
                to="/dashboard"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-[12px] font-bold text-white sm:flex-none"
                style={{ background: 'var(--sd-s, #B91C1C)' }}
              >
                Open dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/dashboard?v=import-list"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2.5 text-[12px] font-bold text-slate-700 hover:bg-slate-50 sm:flex-none"
              >
                Push a product
              </Link>
            </div>

            {amazonStores.length > 1 && (
              <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
                <div className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Connected Amazon marketplaces</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {amazonStores.map(store => (
                    <span key={store.platformId} className="rounded-full bg-emerald-50 px-2 py-1 text-[10.5px] font-bold text-emerald-700">
                      {store.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!checking && failed && (
          <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-amber-100 bg-amber-50 px-4 py-4 sm:px-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-500 text-white">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold leading-tight text-amber-900">Amazon did not connect</h1>
                <p className="mt-0.5 text-[11.5px] leading-snug text-amber-800">{returned?.message}</p>
              </div>
            </div>
            <div className="space-y-2 px-4 py-4 text-[11.5px] leading-relaxed text-slate-600 sm:px-5">
              <p>Nothing was changed on your Amazon account and no store was added here. The usual causes:</p>
              <ul className="list-disc space-y-1 pl-4">
                <li>The consent screen was closed or “Cancel” was pressed.</li>
                <li>Signing in to Seller Central took longer than 15 minutes.</li>
                <li>Amazon approved the store but this deployment could not save the token.</li>
              </ul>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-3.5 sm:px-5">
              <Link
                to="/dashboard?v=stores"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-[12px] font-bold text-white sm:flex-none"
                style={{ background: 'var(--sd-s, #B91C1C)' }}
              >
                Try connecting again
              </Link>
              <Link to="/dashboard" className="flex flex-1 items-center justify-center rounded-lg border border-slate-200 px-4 py-2.5 text-[12px] font-bold text-slate-700 hover:bg-slate-50 sm:flex-none">
                Back to dashboard
              </Link>
            </div>
          </div>
        )}

        {!checking && !connected && !failed && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-4 sm:px-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-300 text-white">
                <Store className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="text-lg font-extrabold leading-tight text-slate-900">No Amazon return on this page</h1>
                <p className="mt-0.5 text-[11.5px] leading-snug text-slate-600">
                  This page shows the result of an Amazon connection. Open it straight after approving SafeDropship in Seller Central.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 px-4 py-3.5 sm:px-5">
              <Link
                to="/dashboard?v=stores"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-[12px] font-bold text-white sm:flex-none"
                style={{ background: 'var(--sd-s, #B91C1C)' }}
              >
                Connect Amazon <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <Link to="/dashboard" className="flex flex-1 items-center justify-center rounded-lg border border-slate-200 px-4 py-2.5 text-[12px] font-bold text-slate-700 hover:bg-slate-50 sm:flex-none">
                Back to dashboard
              </Link>
            </div>
          </div>
        )}

        {!checking && !signedIn && connected && (
          <p className="mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] leading-snug text-slate-600">
            Your sign-in session has ended in this browser. The store is still connected to your account —{' '}
            <Link to="/login" className="font-bold text-slate-900 underline">sign in again</Link> to use it.
          </p>
        )}

        {!checking && connected && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
            <span className="text-[11px] text-slate-500">
              Connected the wrong store?{' '}
              {amazonStores.length === 1 ? `Remove ${amazonStores[0].name} from this browser and account.` : 'Remove a marketplace from this browser and account.'}
            </span>
            <button
              type="button"
              onClick={() => {
                for (const store of amazonStores) disconnect(store.platformId)
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
            >
              Disconnect
            </button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {AMAZON_MARKETPLACES.map(item => (
            <Link
              key={item.id}
              to={`/dashboard?v=stores`}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-500 hover:border-slate-300 hover:text-slate-800"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'emerald' }) {
  return (
    <div className="rounded-xl border border-slate-200 px-3 py-2">
      <div className="text-[9.5px] font-extrabold uppercase tracking-[0.12em] text-slate-500">{label}</div>
      <div className={`mt-0.5 text-[12px] font-bold ${tone === 'emerald' ? 'text-emerald-700' : 'text-slate-900'}`}>{value}</div>
    </div>
  )
}
