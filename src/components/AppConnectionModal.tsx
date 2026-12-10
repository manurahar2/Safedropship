import { useState } from 'react'
import { CheckCircle2, Loader2, Lock, ShieldCheck, X } from 'lucide-react'
import {
  connectAmazonStore, saveConnection, type AppConnection, type AppDefinition,
} from '../data/appsService'

const isAmazon = (id: string) => id.startsWith('amazon')

/**
 * One-click connection sheet. There is no field to fill in: Amazon is checked on
 * the server against this deployment's own Amazon token, and every other
 * marketplace is enabled on the customer's behalf by SafeDropship. No token, key
 * or seller credential is ever requested, shown or stored in the browser.
 */
export default function AppConnectionModal({
  app,
  existing,
  onClose,
  onSaved,
}: {
  app: AppDefinition
  existing?: AppConnection
  onClose: () => void
  onSaved: (connection: AppConnection) => void
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const oauth = isAmazon(app.id)

  const submit = async () => {
    setError('')
    setLoading(true)
    try {
      if (oauth) {
        const connection = await connectAmazonStore()
        onSaved(connection)
        return
      }
      const connection = await saveConnection({
        appId: app.id,
        name: app.name,
        kind: app.kind,
        account: 'SafeDropship managed',
        method: 'managed',
      })
      onSaved(connection)
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not connect ${app.name}.`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div
        className="glass-card rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-start justify-between px-5 pt-5">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-maroon-500 font-bold">One-click connection</div>
            <h3 className="text-lg font-bold mt-1">Connect {app.name}</h3>
            <p className="text-[11px] text-slate-400 mt-1">{app.desc}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-white/10" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-glassborder bg-navy-900/60 p-3.5 space-y-2">
            <div className="text-xs font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              {oauth ? (isAmazon(app.id) ? 'Checked on the server' : 'Authorize in one tap') : 'Enabled automatically'}
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {oauth
                ? isAmazon(app.id)
                  ? `SafeDropship checks its stored Amazon token with ${app.name} on its own server. You stay on this page — there is no sign-in step, no redirect and no token in the browser.`
                  : `You'll be taken to ${app.name}'s own sign-in page, approve SafeDropship, and come straight back here. We never ask for a token, key or seller credential.`
                : `SafeDropship activates ${app.name} for your account on its own secure connection — there is nothing to paste or configure.`}
            </p>
          </div>

          {existing && (
            <div className="text-[11px] text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Already connected{existing.account ? ` · ${existing.account}` : ''}
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300">{error}</div>
          )}

          <button
            onClick={() => { void submit() }}
            disabled={loading}
            className="w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            {loading ? 'Checking…' : oauth ? `Connect ${app.name} Store` : `Enable ${app.name}`}
          </button>

          <div className="text-[10px] text-slate-500 leading-relaxed flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
            Authorization tokens stay on SafeDropship's servers and are written to your private account document. They are never shown in the app.
          </div>
        </div>
      </div>
    </div>
  )
}
