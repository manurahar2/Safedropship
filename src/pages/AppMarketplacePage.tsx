import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, BadgeCheck, CheckCircle2, ExternalLink, LayoutGrid, Loader2, Search, ShieldCheck, Sparkles, X,
} from 'lucide-react'
import {
  APP_CATEGORIES, MARKETPLACE_APPS, categoryLabelOf, type AppCategory, type MarketplaceApp,
} from '../data/appMarketplace'
import { installApp, startAuthorization, useInstalledApps, type InstalledApp } from '../data/installedApps'
import SupplierAuthModal from '../components/SupplierAuthModal'

type Pending = { app: MarketplaceApp } | null

export default function AppMarketplacePage() {
  const { apps, count } = useInstalledApps()
  const [category, setCategory] = useState<'all' | AppCategory>('all')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const [detail, setDetail] = useState<MarketplaceApp | null>(null)
  const [bridge, setBridge] = useState<Pending>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const installed = useMemo(() => new Map(apps.map(app => [app.appId, app])), [apps])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return MARKETPLACE_APPS.filter(app => category === 'all' || app.category === category).filter(app => {
      if (!needle) return true
      return (
        app.name.toLowerCase().includes(needle)
        || app.desc.toLowerCase().includes(needle)
        || app.regions.toLowerCase().includes(needle)
        || categoryLabelOf(app).toLowerCase().includes(needle)
      )
    })
  }, [category, query])

  const install = async (app: MarketplaceApp) => {
    setBusy(app.id)
    setError('')
    try {
      await installApp(app.id)
      setNotice(`${app.name} installed — the next step is Login & Authorize.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not install ${app.name}.`)
    } finally {
      setBusy('')
    }
  }

  const authorize = async (app: MarketplaceApp) => {
    setBusy(app.id)
    setError('')
    try {
      const start = await startAuthorization(app.id)
      if (start.mode === 'oauth') {
        window.location.assign(start.url)
        return
      }
      setBridge({ app })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the supplier authorization.')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="min-h-screen bg-navy-950 text-white">
      <header className="border-b border-glassborder bg-navy-900/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-4">
          <Link to="/dashboard" className="flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-white">
            <LayoutGrid className="h-4 w-4" /> Apps &amp; Suppliers
          </Link>
          <span className="rounded-full border border-glassborder px-2 py-0.5 text-[10px] font-bold text-slate-400">
            {MARKETPLACE_APPS.length} apps
          </span>
          <Link to="/my-installed-apps" className="ml-auto flex items-center gap-1.5 rounded-lg border border-glassborder px-3 py-2 text-xs font-semibold hover:bg-white/5">
            My Installed Apps
            <span className="rounded-full bg-maroon-700 px-1.5 py-0.5 text-[10px] font-bold text-white">{count}</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        <div>
          <h1 className="text-2xl font-extrabold">Chinese Supplier &amp; Dropshipping App Store</h1>
          <p className="mt-1 text-sm text-slate-400">
            Search a supplier, install it, sign in on their site and authorize. No API keys, ever.
          </p>
        </div>

        <div className="glass-card rounded-xl p-4">
          <div className="flex items-center gap-2 rounded-lg border border-glassborder bg-navy-950 px-3 py-2.5">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Search any app, supplier or agent — e.g. CJ, 1688, AliExpress, Zendrop…"
              aria-label="Search apps"
              className="w-full bg-transparent text-sm outline-none placeholder:text-slate-500"
            />
            {query && (
              <button onClick={() => setQuery('')} className="text-slate-500 hover:text-white" aria-label="Clear search">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {APP_CATEGORIES.map(item => (
              <button
                key={item.id}
                onClick={() => setCategory(item.id)}
                className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold transition ${category === item.id
                  ? 'border-maroon-600/50 bg-maroon-700/25 text-maroon-400'
                  : 'border-glassborder bg-navy-800 text-slate-300 hover:border-slate-500/50'}`}
              >
                {item.label}
              </button>
            ))}
            <span className="ml-auto self-center text-[10px] text-slate-500">{visible.length} shown</span>
          </div>
        </div>

        {notice && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> {notice}
            <Link to="/my-installed-apps" className="ml-auto underline">Open My Installed Apps</Link>
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">{error}</div>
        )}

        {visible.length === 0 ? (
          <div className="glass-card rounded-2xl p-10 text-center">
            <Search className="mx-auto mb-2 h-6 w-6 text-slate-600" />
            <p className="text-sm text-slate-300">No app matches “{query}”.</p>
            <p className="mt-1 text-xs text-slate-500">Try “CJ”, “1688”, “agent” or switch the category filter.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map(app => {
              const record = installed.get(app.id)
              return (
                <div key={app.id} className="glass-card flex flex-col rounded-xl p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white" style={{ background: app.color }}>
                      {app.initial}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 font-semibold">
                        {app.name}
                        {app.oauth && <BadgeCheck className="h-3.5 w-3.5 text-sky-400" aria-label="Official OAuth available" />}
                      </div>
                      <div className="text-[10px] uppercase tracking-wide text-slate-500">{categoryLabelOf(app)}</div>
                    </div>
                    <StatusBadge record={record} />
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-[11px] leading-snug text-slate-400">{app.desc}</p>
                  <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500">
                    <span className="rounded border border-glassborder px-1.5 py-0.5">{app.regions}</span>
                    {record?.autoSync && <span className="text-emerald-400">auto-sync on</span>}
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => setDetail(app)}
                      className="flex-1 rounded-lg border border-glassborder py-2 text-[11px] font-semibold hover:bg-white/5"
                    >
                      Details
                    </button>
                    {!record ? (
                      <button
                        onClick={() => { void install(app) }}
                        disabled={busy === app.id}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg maroon-btn py-2 text-[11px] font-bold text-white disabled:opacity-60"
                      >
                        {busy === app.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null} Install App
                      </button>
                    ) : record.status === 'installed' ? (
                      <button
                        onClick={() => { void authorize(app) }}
                        disabled={busy === app.id}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg maroon-btn py-2 text-[11px] font-bold text-white disabled:opacity-60"
                      >
                        {busy === app.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />} Login &amp; Authorize
                      </button>
                    ) : (
                      <Link
                        to="/my-installed-apps"
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 py-2 text-[11px] font-bold text-emerald-400"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                      </Link>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </main>

      {detail && (
        <AppDetail
          app={detail}
          record={installed.get(detail.id)}
          busy={busy === detail.id}
          onClose={() => setDetail(null)}
          onInstall={() => { void install(detail) }}
          onAuthorize={() => { void authorize(detail) }}
        />
      )}

      {bridge && (
        <SupplierAuthModal
          app={bridge.app}
          onClose={() => setBridge(null)}
          onAuthorized={() => {
            setNotice(`${bridge.app.name} authorized — authorized and connected.`)
            setBridge(null)
          }}
        />
      )}
    </div>
  )
}

function StatusBadge({ record }: { record?: InstalledApp }) {
  if (!record) return <span className="shrink-0 rounded-full border border-glassborder px-2 py-0.5 text-[9px] font-bold text-slate-500">Not installed</span>
  if (record.status === 'authorized') {
    return <span className="shrink-0 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-bold text-emerald-400">Connected</span>
  }
  return <span className="shrink-0 rounded-full border border-yellow-500/40 bg-yellow-400/10 px-2 py-0.5 text-[9px] font-bold text-yellow-400">Pending auth</span>
}

function AppDetail({
  app, record, busy, onClose, onInstall, onAuthorize,
}: {
  app: MarketplaceApp
  record?: InstalledApp
  busy: boolean
  onClose: () => void
  onInstall: () => void
  onAuthorize: () => void
}) {
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-10 backdrop-blur-sm" onClick={onClose}>
      <div className="glass-card w-full max-w-2xl rounded-2xl p-5" onClick={event => event.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white" style={{ background: app.color }}>
            {app.initial}
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold">{app.name}</h2>
            <div className="text-[10px] uppercase tracking-wide text-slate-500">{categoryLabelOf(app)}</div>
            <div className="mt-1"><StatusBadge record={record} /></div>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-white/10" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-300">{app.desc}</p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-glassborder bg-navy-900/60 p-3">
            <div className="text-[9px] uppercase tracking-wide text-slate-500">Shipping regions</div>
            <div className="mt-0.5 text-xs font-semibold">{app.regions}</div>
          </div>
          <div className="rounded-lg border border-glassborder bg-navy-900/60 p-3">
            <div className="text-[9px] uppercase tracking-wide text-slate-500">Connection</div>
            <div className="mt-0.5 text-xs font-semibold">
              {app.oauth ? 'Official OAuth supplier login' : 'Guided 1-click sign-in bridge'}
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-yellow-500/30 bg-yellow-400/10 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-yellow-300">
            <Sparkles className="h-3.5 w-3.5" /> Install → Login &amp; Authorize → Authorized &amp; Connected
          </div>
          <p className="mt-1 text-[11px] text-yellow-200/80">
            No API key, secret or password is ever requested. You sign in on {app.name}&apos;s own page and confirm.
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {!record && (
            <button onClick={onInstall} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-lg maroon-btn py-2.5 text-sm font-bold text-white disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Install App
            </button>
          )}
          {record && record.status === 'installed' && (
            <button onClick={onAuthorize} disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-lg maroon-btn py-2.5 text-sm font-bold text-white disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Login &amp; Authorize
            </button>
          )}
          {record?.status === 'authorized' && (
            <div className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-500/40 py-2.5 text-sm font-bold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Authorized &amp; Connected
            </div>
          )}
          <a href={app.loginUrl} target="_blank" rel="noopener noreferrer" className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-glassborder py-2.5 text-sm font-semibold hover:bg-white/5">
            <ExternalLink className="h-4 w-4" /> Open supplier
          </a>
        </div>

        {record && (
          <Link to="/my-installed-apps" className="mt-3 flex items-center justify-center gap-1 text-[11px] text-slate-400 hover:text-white">
            Manage this app in My Installed Apps <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </div>
  )
}
