import { useEffect, useState } from 'react'
import { BadgeCheck, Plug, ShieldCheck } from 'lucide-react'
import { getConnectedApps, STORE_APPS, type AppConnection } from '../data/appsService'

export default function ConnectedAppsPanel() {
  const [connections, setConnections] = useState<AppConnection[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    getConnectedApps()
      .then(items => { if (!cancelled) setConnections(items) })
      .catch(() => { /* ignore */ })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const connected = connections.filter(item => item.kind === 'store')

  return (
    <div className="glass-card rounded-xl p-5">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <Plug className="w-5 h-5 text-maroon-500" />
        <div className="font-semibold">Connected Stores</div>
        <span className="ml-auto text-[10px] text-slate-500">
          {loading ? 'Checking…' : `${connected.length}/${STORE_APPS.length} connected`} · Synced from Firestore
        </span>
      </div>
      <div className="text-xs text-slate-400 mb-4">
        Amazon US/UK/IN, eBay US/UK, Etsy, Walmart, WooCommerce, TikTok Shop, Shopify and Flipkart — every connection is saved to your account.
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
        {STORE_APPS.map(def => {
          const connection = connections.find(item => item.appId === def.id)
          return (
            <div
              key={def.id}
              className={`rounded-lg border p-3 ${connection ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-navy-900/50 border-glassborder'}`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {connection ? <BadgeCheck className="w-3.5 h-3.5 text-emerald-400" /> : <ShieldCheck className="w-3.5 h-3.5 text-slate-500" />}
                {def.name}
                <span className="ml-auto text-[9px] font-normal text-slate-500">{def.region}</span>
              </div>
              <div className={`text-[10px] font-bold mt-1 ${connection ? 'text-emerald-400' : 'text-slate-400'}`}>
                {loading ? 'Checking…' : connection ? 'Connected' : 'Not connected'}
              </div>
              {connection && <div className="text-[10px] text-slate-400 truncate mt-0.5">{connection.account}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
