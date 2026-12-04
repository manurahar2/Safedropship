import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, CheckCircle2, ExternalLink, LayoutGrid, Loader2, PackageCheck, RefreshCw, ShieldCheck, Trash2, Zap,
} from 'lucide-react'
import { marketplaceApp } from '../data/appMarketplace'
import {
  setAutoSync, startAuthorization, uninstallApp, useInstalledApps, type InstalledApp,
} from '../data/installedApps'
import SupplierAuthModal from '../components/SupplierAuthModal'

const AUTH_MESSAGES: Record<string, { tone: 'ok' | 'bad'; text: string }> = {
  declined: { tone: 'bad', text: 'Authorization cancelled on the supplier site — nothing was changed.' },
  unavailable: { tone: 'bad', text: 'That supplier OAuth is not configured on this deployment yet. Use Login & Authorize to finish through the guided bridge.' },
  'exchange-failed': { tone: 'bad', text: 'The supplier rejected the authorization. Try Login & Authorize again.' },
  'save-failed': { tone: 'bad', text: 'Authorized, but the status could not be stored. Try again.' },
  unsupported: { tone: 'bad', text: 'That supplier does not support this authorization link.' },
}

export default function MyInstalledAppsPage() {
  const { apps, loading } = useInstalledApps()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState('')
  const [bridgeFor, setBridgeFor] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const authorizedId = params.get('authorized')
  const failure = params.get('authorization')
  const banner = useMemo(() => {
    if (authorizedId) {
      const app = marketplaceApp(authorizedId)
      return { tone: 'ok' as const, text: `${app?.name ?? authorizedId} is authorized and connected.` }
    }
    return failure ? AUTH_MESSAGES[failure] ?? null : null
  }, [authorizedId, failure])

  const authorize = async (app: InstalledApp) => {
    const def = marketplaceApp(app.appId)
    if (!def) return
    setBusy(app.appId)
    setError('')
    try {
      const start = await startAuthorization(app.appId)
      if (start.mode === 'oauth') {
        window.location.assign(start.url)
        return
      }
      setBridgeFor(app.appId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the supplier authorization.')
    } finally {
      setBusy('')
    }
  }

  const toggleSync = async (app: InstalledApp) => {
    setBusy(app.appId)
    try {
      await setAutoSync(app.appId, !app.autoSync)
      setNotice(`${app.name} inventory & price auto-sync ${app.autoSync ? 'paused' : 'enabled'}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The sync setting could not be saved.')
    } finally {
      setBusy('')
    }
  }

  const remove = async (app: InstalledApp) => {
    setBusy(app.appId)
    try {
      await uninstallApp(app.appId)
      setNotice(`${app.name} uninstalled.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The app could not be uninstalled.')
    } finally {
      setBusy('')
    }
  }

  const bridgeApp = bridgeFor ? marketplaceApp(bridgeFor) : null

  return (
    <div className="min-h-screen bg-navy-950 text-white">
      <header className="border-b border-glassborder bg-navy-900/80">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-4">
          <Link to="/dashboard" className="flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-white">
            <PackageCheck className="h-4 w-4" /> My Installed Apps
          </Link>
          <span className="rounded-full border border-glassborder px-2 py-0.5 text-[10px] font-bold text-slate-400">
            {apps.length} installed
          </span>
          <Link to="/apps" className="ml-auto flex items-center gap-1.5 rounded-lg maroon-btn px-3 py-2 text-xs font-bold text-white">
            <LayoutGrid className="h-3.5 w-3.5" /> Apps &amp; Suppliers
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
        <div>
          <h1 className="text-2xl font-extrabold">My Installed Apps</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every supplier app on this account, with its authorization status. Status persists across refreshes and restarts.
          </p>
        </div>

        {banner && (
          <div className={`rounded-lg border px-3 py-2 text-[11px] ${banner.tone === 'ok'
            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            : 'border-red-500/30 bg-red-500/10 text-red-300'}`}
          >
            {banner.text}
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> {notice}
          </div>
        )}
        {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">{error}</div>}

        {loading ? (
          <div className="glass-card flex items-center justify-center gap-2 rounded-xl p-10 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading your installed apps…
          </div>
        ) : apps.length === 0 ? (
          <div className="glass-card rounded-2xl p-10 text-center">
            <PackageCheck className="mx-auto mb-3 h-8 w-8 text-slate-600" />
            <h2 className="text-lg font-bold">No apps installed yet</h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
              Browse the Chinese supplier marketplace, install the apps you source from, then sign in and authorize each one.
            </p>
            <Link to="/apps" className="mt-4 inline-flex items-center gap-1.5 rounded-lg maroon-btn px-4 py-2.5 text-xs font-bold text-white">
              Open Apps &amp; Suppliers <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {apps.map(app => {
              const def = marketplaceApp(app.appId)
              const authorized = app.status === 'authorized'
              return (
                <div key={app.appId} className="glass-card rounded-xl p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
                      style={{ background: def?.color ?? '#1E3A8A' }}
                    >
                      {def?.initial ?? app.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 font-semibold">
                        {app.name}
                        {authorized ? (
                          <span className="flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" /> Authorized &amp; Connected
                          </span>
                        ) : (
                          <span className="rounded-full border border-yellow-500/40 bg-yellow-400/10 px-2 py-0.5 text-[9px] font-bold text-yellow-400">
                            Installed — Pending Authorization
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{def?.desc ?? 'Supplier app'}</div>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-500">
                        <span>Installed {new Date(app.installedAt).toLocaleDateString()}</span>
                        {app.authorizedAt && <span>Authorized {new Date(app.authorizedAt).toLocaleDateString()}</span>}
                        {app.account && <span>{app.account}</span>}
                        {app.autoSync && <span className="text-emerald-400">auto-sync on</span>}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {!authorized ? (
                      <button
                        onClick={() => { void authorize(app) }}
                        disabled={busy === app.appId}
                        className="flex items-center gap-1.5 rounded-lg maroon-btn px-3 py-2 text-[11px] font-bold text-white disabled:opacity-60"
                      >
                        {busy === app.appId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                        Login &amp; Authorize
                      </button>
                    ) : (
                      <button
                        onClick={() => { void authorize(app) }}
                        disabled={busy === app.appId}
                        className="flex items-center gap-1.5 rounded-lg border border-glassborder px-3 py-2 text-[11px] font-semibold hover:bg-white/5 disabled:opacity-60"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Re-authorize
                      </button>
                    )}
                    <a
                      href={def?.loginUrl ?? '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 rounded-lg border border-glassborder px-3 py-2 text-[11px] font-semibold hover:bg-white/5"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> Open Supplier
                    </a>
                    <button
                      onClick={() => { void toggleSync(app) }}
                      disabled={busy === app.appId || !authorized}
                      title={authorized ? 'Toggle inventory & price auto-sync' : 'Authorize first to enable sync'}
                      className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold disabled:opacity-50 ${app.autoSync
                        ? 'border-emerald-500/40 text-emerald-400'
                        : 'border-glassborder hover:bg-white/5'}`}
                    >
                      <Zap className="h-3.5 w-3.5" /> {app.autoSync ? 'Auto-Sync On' : 'Auto-Sync Inventory & Price'}
                    </button>
                    <button
                      onClick={() => { void remove(app) }}
                      disabled={busy === app.appId}
                      className="ml-auto flex items-center gap-1.5 rounded-lg border border-glassborder px-3 py-2 text-[11px] font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-60"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Uninstall
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      {bridgeApp && (
        <SupplierAuthModal
          app={bridgeApp}
          onClose={() => setBridgeFor(null)}
          onAuthorized={() => {
            setNotice(`${bridgeApp.name} authorized — authorized & connected.`)
            setBridgeFor(null)
          }}
        />
      )}
    </div>
  )
}
