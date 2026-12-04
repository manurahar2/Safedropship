import { useState } from 'react'
import { CheckCircle2, ExternalLink, KeyRound, Loader2, Lock, X } from 'lucide-react'
import { saveConnection, type AppConnection, type AppDefinition } from '../data/appsService'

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
  const [account, setAccount] = useState(existing?.account ?? '')
  const [token, setToken] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!account.trim()) {
      setError(`Enter your ${app.accountLabel.toLowerCase()}.`)
      return
    }
    if (token.trim().length < 6) {
      setError(`Paste a valid ${app.tokenLabel} (at least 6 characters).`)
      return
    }
    setLoading(true)
    try {
      const connection = await saveConnection({
        appId: app.id,
        name: app.name,
        kind: app.kind,
        account,
        token,
      })
      setDone(true)
      window.setTimeout(() => onSaved(connection), 600)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect this app.')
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
            <div className="text-[10px] uppercase tracking-widest text-maroon-500 font-bold">App connection</div>
            <h3 className="text-lg font-bold mt-1">Connect {app.name}</h3>
            <p className="text-[11px] text-slate-400 mt-1">{app.desc}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-white/10" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4">
          <label className="block text-[10px] uppercase tracking-wide text-slate-500">
            {app.accountLabel}
            <input
              value={account}
              onChange={event => setAccount(event.target.value)}
              placeholder={app.accountPlaceholder}
              autoComplete="username"
              className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-600"
            />
          </label>

          <label className="block text-[10px] uppercase tracking-wide text-slate-500">
            {app.tokenLabel}
            <div className="relative mt-1">
              <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={token}
                onChange={event => setToken(event.target.value)}
                placeholder={app.tokenPlaceholder}
                autoComplete="off"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-600"
              />
            </div>
          </label>

          {existing && (
            <div className="text-[11px] text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Currently connected as {existing.account} ({existing.credentialHint})
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300">{error}</div>
          )}
          {done && (
            <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Connected and saved to your Firestore account.
            </div>
          )}

          <button
            type="submit"
            disabled={loading || done}
            className="w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
            {loading ? 'Saving to Firestore…' : done ? 'Connected' : 'Connect & Login'}
          </button>

          <div className="text-[10px] text-slate-500 leading-relaxed flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" />
            Credentials are sent over TLS to Firestore and stored per user in your account. Only a masked hint is shown here — the full token is never displayed again.
          </div>
        </form>
      </div>
    </div>
  )
}
