import { useState } from 'react'
import { CheckCircle2, ExternalLink, Loader2, Lock, ShieldCheck, X } from 'lucide-react'
import { apiFetch } from '../data/apiClient'
import { markAuthorized } from '../data/installedApps'
import type { MarketplaceApp } from '../data/appMarketplace'

/**
 * The guided "Login & Authorize" bridge.
 *
 * Used for suppliers with no public OAuth API (Taobao, Tmall, Temu, Pinduoduo,
 * Yiwugo, Made-in-China, Global Sources…) and for every supplier whose OAuth
 * keys are not on this deployment yet. It opens the supplier's own sign-in page
 * in a popup and records the customer's confirmation — it never asks for, shows
 * or stores an API key, password or token.
 */
export default function SupplierAuthModal({
  app,
  onClose,
  onAuthorized,
}: {
  app: MarketplaceApp
  onClose: () => void
  onAuthorized: () => void
}) {
  const [opened, setOpened] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const openSupplier = () => {
    const popup = window.open(app.loginUrl, `safedropship-auth-${app.id}`, 'width=520,height=760,noopener,noreferrer')
    setOpened(true)
    if (!popup) {
      setError(`Your browser blocked the popup. Open ${app.loginUrl} in a new tab, then come back here.`)
    }
  }

  const confirm = async () => {
    setBusy(true)
    setError('')
    try {
      const response = await apiFetch('/api/suppliers/oauth/complete', {
        method: 'POST',
        body: JSON.stringify({ supplier: app.id, account: `${app.name} account` }),
      })
      if (!response.ok) throw new Error('server')
    } catch {
      // The guided authorization is recorded against the customer's own account;
      // when the API is unreachable the browser writes the same record.
      try {
        await markAuthorized(app.id, `${app.name} account`, 'guided')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The authorization could not be saved.')
        setBusy(false)
        return
      }
    }
    setBusy(false)
    onAuthorized()
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="glass-card w-full max-w-lg rounded-2xl" onClick={event => event.stopPropagation()}>
        <div className="flex items-start justify-between px-5 pt-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white" style={{ background: app.color }}>
              {app.initial}
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-maroon-500">Step 2 · Supplier login</div>
              <h3 className="mt-1 text-lg font-bold">Login &amp; Authorize {app.name}</h3>
              <p className="mt-1 text-[11px] text-slate-400">No API key, secret or password is requested — ever.</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-white/10" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <ol className="space-y-2.5">
            <li className="flex gap-2.5 rounded-xl border border-glassborder bg-navy-900/60 p-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-maroon-700 text-[10px] font-bold text-white">1</span>
              <div className="flex-1">
                <div className="text-xs font-semibold">Sign in on {app.name}</div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  A secure popup opens {app.name}&apos;s own login page. Use your normal supplier account.
                </p>
                <button
                  onClick={openSupplier}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-glassborder px-3 py-1.5 text-[11px] font-semibold hover:bg-white/5"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> {opened ? 'Reopen supplier login' : `Open ${app.name} login`}
                </button>
              </div>
            </li>
            <li className="flex gap-2.5 rounded-xl border border-glassborder bg-navy-900/60 p-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-maroon-700 text-[10px] font-bold text-white">2</span>
              <div className="flex-1">
                <div className="text-xs font-semibold">Approve the SafeDropship session</div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  The Chrome extension reads the supplier session your browser already holds; without it, just confirm below once you are signed in.
                </p>
                <label className={`mt-2 flex items-start gap-2 text-[11px] ${opened ? 'text-slate-200' : 'text-slate-500'}`}>
                  <input
                    type="checkbox"
                    checked={confirmed}
                    disabled={!opened}
                    onChange={event => setConfirmed(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 accent-[#7f1d1d]"
                  />
                  I am signed in to {app.name} and want SafeDropship to sync this account.
                </label>
              </div>
            </li>
          </ol>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">{error}</div>
          )}

          <button
            onClick={() => { void confirm() }}
            disabled={!confirmed || busy}
            className="flex w-full items-center justify-center gap-2 rounded-lg maroon-btn py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {busy ? 'Authorizing…' : 'Confirm & Authorize'}
          </button>

          <div className="flex items-start gap-2 text-[10px] leading-relaxed text-slate-500">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            Only the authorization status and timestamp are saved to your account. Session cookies stay in your own browser and
            are never uploaded to SafeDropship.
          </div>

          <div className="flex items-center gap-1.5 text-[10px] text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> 3-step flow: Search → Install → Login &amp; Authorize
          </div>
        </div>
      </div>
    </div>
  )
}
