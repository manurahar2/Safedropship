import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2, Download, ExternalLink, KeyRound, Link2, Loader2, ShieldCheck, Store, X,
} from 'lucide-react'
import {
  CONNECTIONS_CHANGED_EVENT, SUPPLIER_APPS, appDefinition, disconnectApp, getConnectedApps, saveConnection,
  type AppConnection, type AppId,
} from '../data/appsService'

/**
 * Suppliers — the DSers-style connection hub.
 *
 * Every card writes a document to `users/{uid}/connections/{appId}`, so the
 * connection survives a refresh, a reopen and a different device.
 */
export default function SuppliersPage({ notify }: { notify: (message: string) => void }) {
  const navigate = useNavigate()
  const [connections, setConnections] = useState<AppConnection[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<AppId | null>(null)
  const [form, setForm] = useState({ account: '', key: '', secret: '' })
  const [saving, setSaving] = useState(false)

  const refresh = () => {
    getConnectedApps()
      .then(next => setConnections(next))
      .catch(() => { /* the page still renders the connect cards */ })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    refresh()
    window.addEventListener(CONNECTIONS_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(CONNECTIONS_CHANGED_EVENT, refresh)
  }, [])

  const connectionFor = (id: AppId) => connections.find(item => item.appId === id) ?? null

  const openConnect = (id: AppId) => {
    const existing = connectionFor(id)
    setEditing(id)
    setForm({ account: existing?.account ?? '', key: '', secret: '' })
  }

  const submit = async () => {
    if (!editing) return
    const def = appDefinition(editing)
    if (!form.key.trim()) { notify(`Paste your ${def?.tokenLabel ?? 'API key'} first`); return }
    setSaving(true)
    try {
      await saveConnection({
        appId: editing,
        name: def?.name ?? editing,
        kind: 'supplier',
        account: form.account.trim(),
        token: form.key.trim(),
        secret: form.secret.trim() || undefined,
      })
      notify(`${def?.name ?? editing} connected and saved to your account`)
      setEditing(null)
      refresh()
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save that connection')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (id: AppId) => {
    const def = appDefinition(id)
    await disconnectApp(id)
    notify(`${def?.name ?? id} disconnected`)
    refresh()
  }

  const connectedCount = SUPPLIER_APPS.filter(app => connectionFor(app.id)).length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Suppliers</h1>
          <p className="text-sm text-slate-400 mt-1">
            Connect your supplier accounts once — SafeDropship keeps them in your Firestore account so they stay linked after a refresh or on another device.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => navigate('/dashboard?section=importer')} className="px-3 py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5 flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5" /> Import by URL
          </button>
          <button onClick={() => navigate('/dashboard?section=extension')} className="maroon-btn text-white px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Chrome extension
          </button>
        </div>
      </div>

      <div className="glass-card rounded-xl p-4 flex flex-wrap items-center gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-400" />
        <div className="flex-1 min-w-[220px]">
          <div className="text-sm font-semibold">{loading ? 'Loading your connections…' : `${connectedCount} of ${SUPPLIER_APPS.length} suppliers connected`}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Saved per account under <code className="text-slate-300">users/{'{uid}'}/connections</code> and protected by Firestore rules.
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400" /> {loading ? 'Checking' : 'Auto-restored'}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {SUPPLIER_APPS.map(app => {
          const connection = connectionFor(app.id)
          return (
            <div key={app.id} className="glass-card rounded-xl p-4 flex flex-col">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0" style={{ background: app.color ?? '#1E3A8A' }}>
                  {app.initial ?? app.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold flex items-center gap-2">{app.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{app.desc}</div>
                </div>
                {connection && (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Linked
                  </span>
                )}
              </div>

              {connection ? (
                <div className="mt-3 rounded-lg bg-navy-900/60 border border-glassborder p-2.5 text-[11px] space-y-1">
                  <div className="flex justify-between gap-2"><span className="text-slate-500">Account</span><span className="text-slate-200 truncate">{connection.account || '—'}</span></div>
                  <div className="flex justify-between gap-2"><span className="text-slate-500">Credential</span><span className="text-slate-200">{connection.credentialHint}</span></div>
                  <div className="flex justify-between gap-2"><span className="text-slate-500">Saved</span><span className="text-slate-200">{new Date(connection.connectedAt).toLocaleDateString()}</span></div>
                </div>
              ) : (
                <div className="mt-3 rounded-lg border border-dashed border-glassborder p-2.5 text-[11px] text-slate-500">
                  Needs {app.credentialHint ?? `${app.tokenLabel}`}.
                </div>
              )}

              <div className="flex gap-2 mt-3">
                <button onClick={() => openConnect(app.id)} className={`flex-1 py-2 rounded-lg text-xs font-semibold ${connection ? 'border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10' : 'maroon-btn text-white'}`}>
                  {connection ? 'Update key' : 'Connect'}
                </button>
                {connection && (
                  <button onClick={() => void remove(app.id)} className="px-3 py-2 rounded-lg border border-glassborder text-xs font-semibold text-slate-300 hover:bg-white/5">Remove</button>
                )}
                {app.docsUrl && (
                  <a href={app.docsUrl} target="_blank" rel="noopener noreferrer" className="px-2.5 py-2 rounded-lg border border-glassborder text-slate-300 hover:bg-white/5" title="Where to get these keys">
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-3 flex items-center gap-2"><Store className="w-4 h-4 text-maroon-500" /> How supplier search works</div>
        <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside">
          <li>Connect a supplier above. The key is stored only in your own Firestore document.</li>
          <li>Open <button onClick={() => navigate('/dashboard?section=importer')} className="text-maroon-400 underline">Products</button> and search — every connected supplier is queried through <code className="text-slate-200">/api/search-products</code>, server-side, so browser CORS never blocks it.</li>
          <li>Suppliers without a key show an inline “Add key” card instead of an empty grid; the verified SafeDropship catalogue always fills the page.</li>
          <li>Click any product to see images, variants, supplier cost, a profit calculator and a 1-click import into My Products (saved to <code className="text-slate-200">users/{'{uid}'}/products</code>).</li>
        </ol>
      </div>

      {editing && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onClick={() => setEditing(null)}>
          <div className="glass-card w-full max-w-md rounded-2xl p-5" onClick={event => event.stopPropagation()}>
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="font-semibold flex items-center gap-2"><KeyRound className="w-4 h-4 text-maroon-500" /> Connect {appDefinition(editing)?.name}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{appDefinition(editing)?.credentialHint}</div>
              </div>
              <button onClick={() => setEditing(null)} className="p-1 rounded hover:bg-white/10" aria-label="Close"><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3">
              <label className="block text-[11px] text-slate-400">{appDefinition(editing)?.accountLabel}
                <input value={form.account} onChange={event => setForm({ ...form, account: event.target.value })}
                  placeholder={appDefinition(editing)?.accountPlaceholder}
                  className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
              </label>
              <label className="block text-[11px] text-slate-400">{appDefinition(editing)?.tokenLabel}
                <input value={form.key} onChange={event => setForm({ ...form, key: event.target.value })}
                  placeholder={appDefinition(editing)?.tokenPlaceholder} type="password"
                  className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
              </label>
              {appDefinition(editing)?.secretLabel && (
                <label className="block text-[11px] text-slate-400">{appDefinition(editing)?.secretLabel}
                  <input value={form.secret} onChange={event => setForm({ ...form, secret: event.target.value })}
                    placeholder={appDefinition(editing)?.secretPlaceholder} type="password"
                    className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none" />
                </label>
              )}
              <p className="text-[10px] text-slate-500">
                Only your account can read this document. Disconnecting removes it immediately.
              </p>
              <div className="flex gap-2 pt-1">
                <button onClick={() => setEditing(null)} className="flex-1 py-2.5 rounded-lg border border-glassborder text-sm hover:bg-white/5">Cancel</button>
                <button onClick={() => void submit()} disabled={saving} className="flex-1 maroon-btn text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-60 flex items-center justify-center gap-2">
                  {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</> : 'Save connection'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
