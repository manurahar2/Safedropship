import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BadgeCheck, CheckCircle2, Download, Link2, Loader2, RefreshCw, Search, ShieldCheck, Store, Zap,
} from 'lucide-react'
import {
  CONNECTIONS_CHANGED_EVENT, SUPPLIER_APPS, appDefinition, connectAmazonStore,
  disconnectApp, getConnectedApps, type AppConnection,
} from '../data/appsService'

/**
 * Suppliers — zero-setup sourcing hub.
 *
 * Supplier feeds run on SafeDropship's own platform credentials, so there is
 * nothing to connect, paste or approve for AliExpress, 1688, CJ, Alibaba or
 * DSers: every card is live from the first second. The only action on this page
 * is the 1-click Amazon store connection, which uses Amazon's OAuth consent flow.
 */
export default function SuppliersPage({ notify }: { notify: (message: string) => void }) {
  const navigate = useNavigate()
  const [connections, setConnections] = useState<AppConnection[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')

  const refresh = () => {
    getConnectedApps()
      .then(next => setConnections(next))
      .catch(() => { /* the page still renders */ })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    refresh()
    window.addEventListener(CONNECTIONS_CHANGED_EVENT, refresh)
    return () => window.removeEventListener(CONNECTIONS_CHANGED_EVENT, refresh)
  }, [])

  const connect = async () => {
    setBusy('amazon')
    try {
      await connectAmazonStore('amazon-us')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not start the Amazon connection')
      setBusy('')
    }
  }

  const remove = async (appId: AppConnection['appId'], name: string) => {
    setBusy(appId)
    await disconnectApp(appId)
    notify(`${name} disconnected`)
    refresh()
    setBusy('')
  }

  const amazon = connections.find(item => item.appId.startsWith('amazon'))
  const stores = connections.filter(item => item.kind === 'store')

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Suppliers</h1>
          <p className="text-sm text-slate-400 mt-1">
            AliExpress, 1688, CJ Dropshipping, Alibaba and DSers are connected on SafeDropship's side — search, preview and import straight away.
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
        <span className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
        </span>
        <div className="flex-1 min-w-[220px]">
          <div className="text-sm font-semibold">All 5 supplier feeds are active</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            No API keys, no setup screens. Supplier credentials live only on SafeDropship's servers.
          </div>
        </div>
        <button onClick={() => navigate('/dashboard?section=importer')} className="px-3 py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5 flex items-center gap-1.5">
          <Search className="w-3.5 h-3.5" /> Search products
        </button>
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="w-11 h-11 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0" style={{ background: '#FF9900' }}>A</div>
          <div className="flex-1 min-w-[220px]">
            <div className="font-semibold flex items-center gap-2">
              Connect Amazon Store
              {amazon && (
                <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Linked
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug max-w-2xl">
              One click opens Amazon Seller Central, you approve SafeDropship, and your orders, FBA shipments and buy-box prices start syncing.
              No refresh token, client id, client secret or seller id — ever.
            </p>
            {!amazon && !loading && (
              <p className="text-[10px] text-slate-500 mt-1.5">Amazon connection is not configured on this deployment yet.</p>
            )}
          </div>
          <button
            onClick={() => { void connect() }}
            disabled={busy === 'amazon'}
            className="maroon-btn text-white px-4 py-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 disabled:opacity-60"
          >
            {busy === 'amazon' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
            {amazon ? 'Reconnect Amazon' : 'Connect Amazon Store'}
          </button>
        </div>

        {stores.length > 0 && (
          <div className="mt-4 space-y-2">
            {stores.map(store => (
              <div key={store.appId} className="flex flex-wrap items-center gap-2 rounded-lg border border-glassborder bg-navy-900/50 px-3 py-2">
                <BadgeCheck className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-semibold">{appDefinition(store.appId)?.name ?? store.name}</span>
                <span className="text-[10px] text-slate-400">{store.account}</span>
                <span className="text-[10px] text-slate-500">· connected {new Date(store.connectedAt).toLocaleDateString()}</span>
                <button
                  onClick={() => { void remove(store.appId, store.name) }}
                  disabled={busy === store.appId}
                  className="ml-auto px-2.5 py-1 rounded-lg border border-glassborder text-[10px] font-semibold hover:bg-white/5 disabled:opacity-50"
                >
                  {busy === store.appId ? 'Removing…' : 'Disconnect'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {SUPPLIER_APPS.map(app => (
          <div key={app.id} className="glass-card rounded-xl p-4 flex flex-col">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-lg flex items-center justify-center text-white font-bold text-sm shrink-0" style={{ background: app.color ?? '#1E3A8A' }}>
                {app.initial ?? app.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold flex items-center gap-2">{app.name}</div>
                <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{app.desc}</div>
              </div>
              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400 shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" /> Active
              </span>
            </div>

            <div className="mt-3 rounded-lg bg-navy-900/60 border border-glassborder p-2.5 text-[11px] space-y-1">
              <div className="flex justify-between gap-2"><span className="text-slate-500">Search</span><span className="text-slate-200">Live catalog</span></div>
              <div className="flex justify-between gap-2"><span className="text-slate-500">Setup needed</span><span className="text-emerald-400">None</span></div>
            </div>

            <button
              onClick={() => navigate('/dashboard?section=importer')}
              className="mt-3 w-full py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5 flex items-center justify-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" /> Search {app.name}
            </button>
          </div>
        ))}
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-3 flex items-center gap-2"><Store className="w-4 h-4 text-maroon-500" /> How sourcing works now</div>
        <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside">
          <li>Open <button onClick={() => navigate('/dashboard?section=importer')} className="text-maroon-400 underline">Products</button> and search a keyword — every supplier is queried through <code className="text-slate-200">/api/search-products</code> on SafeDropship's own credentials.</li>
          <li>Click any product for images, variants, supplier cost, a profit calculator and 1-click import into My Products.</li>
          <li>Have a supplier link? Paste it into Import by URL, or install the Chrome extension for a one-click import button on supplier pages.</li>
          <li>Amazon is the only connection you make yourself, and it is a single OAuth approval — never a pasted token.</li>
        </ol>
      </div>

      {!loading && connections.length === 0 && (
        <div className="flex justify-center">
          <button onClick={refresh} className="px-3 py-2 rounded-lg border border-glassborder text-[11px] font-semibold hover:bg-white/5 flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh connections
          </button>
        </div>
      )}
    </div>
  )
}
