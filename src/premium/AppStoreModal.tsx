import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, ArrowUpRight, Check, ExternalLink, Minus, Plus, Search, X } from 'lucide-react'
import { APP_GROUPS, PREMIUM_APPS, appById, useInstalled, type PremiumApp } from './appStore'
import { appUrlFor } from './logins'
import { usePremium } from './context'

/** Full App Store: all apps grouped by category, and only installed ones. */
export default function AppStoreModal({ initialTab = 'all', onClose }: { initialTab?: 'all' | 'installed'; onClose: () => void }) {
  const { notify, go, openStoreCenter } = usePremium()
  const { isInstalled, install, uninstall, installed, count } = useInstalled()
  const [tab, setTab] = useState<'all' | 'installed'>(initialTab)
  const [query, setQuery] = useState('')
  const [installing, setInstalling] = useState<string | null>(null)
  const [opened, setOpened] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const installTimer = useRef<number | null>(null)

  const pending = installing ? appById(installing) ?? null : null

  useEffect(() => () => { if (installTimer.current) window.clearInterval(installTimer.current) }, [])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return PREMIUM_APPS.filter(app => !needle || `${app.name} ${app.group} ${app.desc}`.toLowerCase().includes(needle))
  }, [query])

  const installedApps = useMemo(
    () => PREMIUM_APPS.filter(app => installed.includes(app.id)),
    [installed],
  )

  const startInstall = (app: PremiumApp) => {
    if (installTimer.current) window.clearInterval(installTimer.current)
    installTimer.current = null
    setInstalling(app.id)
    setOpened(false)
    setBusy(false)
    setProgress(0)
    setError('')
  }

  const closeInstall = () => {
    if (installTimer.current) window.clearInterval(installTimer.current)
    installTimer.current = null
    setInstalling(null)
    setOpened(false)
    setBusy(false)
    setProgress(0)
    setError('')
  }

  const openLogin = (app: PremiumApp) => {
    window.open(appUrlFor(app.id), '_blank', 'noopener,noreferrer')
    setOpened(true)
    setError('')
  }

  const finishInstall = (app: PremiumApp) => {
    if (!opened) {
      setError(`Open the ${app.name} login page first, sign in, then press Finish install.`)
      return
    }
    setError('')
    setBusy(true)
    setProgress(0)
    let step = 0
    installTimer.current = window.setInterval(() => {
      step += 10
      setProgress(step)
      if (step < 100) return
      if (installTimer.current) window.clearInterval(installTimer.current)
      installTimer.current = null
      install(app.id)
      notify(`${app.name} installed successfully!`)
      setBusy(false)
      setInstalling(null)
      setProgress(0)
      setOpened(false)
    }, 120)
  }

  const onUninstall = (app: PremiumApp) => {
    uninstall(app.id)
    notify(`${app.name} uninstalled`)
  }

  const openWorkspace = (app: PremiumApp) => {
    onClose()
    go(`app:${app.id}`)
  }

  const card = (app: PremiumApp) => {
    const active = isInstalled(app.id)
    return (
      <div
        key={app.id}
        className={`sd-card flex flex-col gap-2 p-3 transition ${active ? 'ring-1 ring-emerald-200' : 'hover:border-[color:var(--sd-s)]'}`}
      >
        <div className="flex items-start gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white" style={{ background: app.color }}>{app.initial}</span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12.5px] font-bold text-slate-900">{app.name}</div>
            <div className="text-[10px] text-slate-500">{app.group}</div>
          </div>
          {active ? (
            <div className="flex items-center gap-1">
              <button
                onClick={() => openWorkspace(app)}
                title="Open workspace"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                aria-label={`Open ${app.name}`}
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                onClick={() => onUninstall(app)}
                title="Uninstall"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-500 hover:bg-rose-100 hover:text-rose-600"
                aria-label={`Uninstall ${app.name}`}
              >
                <Minus className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => startInstall(app)}
              title="Install"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:border-[color:var(--sd-s)] hover:text-[color:var(--sd-s)]"
              aria-label={`Install ${app.name}`}
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
        <p className="line-clamp-2 text-[10.5px] leading-snug text-slate-500">{app.desc}</p>
        {active ? (
          <div className="mt-auto flex gap-1.5">
            <button
              onClick={() => openWorkspace(app)}
              className="flex-1 rounded-lg py-1.5 text-[10.5px] font-bold text-white"
              style={{ background: 'var(--sd-s)' }}
            >Open</button>
            <button
              onClick={() => onUninstall(app)}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[10.5px] font-bold text-emerald-700"
              aria-label={`Uninstall ${app.name}`}
            >−</button>
          </div>
        ) : (
          <button
            onClick={() => startInstall(app)}
            className="sd-btn-primary mt-auto w-full rounded-lg py-1.5 text-[10.5px] font-bold text-white"
            style={{ background: 'var(--sd-s)' }}
          >Install +</button>
        )}
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm" onClick={onClose}>
      <div className="sd-card flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden" onClick={event => event.stopPropagation()}>
        <button
          onClick={() => { onClose(); openStoreCenter('amazon') }}
          className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-left hover:bg-amber-100"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-extrabold text-white" style={{ background: '#E47911' }}>A</span>
          <span className="text-[11.5px] font-bold text-slate-900">Amazon seller? Connect in one click</span>
          <span className="text-[10.5px] text-slate-600">— no PA-API key, no client secret, no password. Amazon signs you in on its own page.</span>
          <span className="ml-auto text-[10.5px] font-bold text-[#B45309]">Connect Amazon →</span>
        </button>

        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <div className="text-base font-bold text-slate-900">{pending ? `Install ${pending.name}` : 'App Store'}</div>
            <div className="text-[10.5px] text-slate-500">
              {pending
                ? 'Sign in on the platform’s own page, then finish the install here.'
                : 'Connect marketplaces, ERPs and AI tools — installed apps appear in your sidebar instantly.'}
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close app store"><X className="h-5 w-5" /></button>
        </div>

        {pending ? (
          <div className="flex-1 overflow-y-auto p-4">
            <button onClick={closeInstall} className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Apps
            </button>
            <div className="sd-card mx-auto mt-3 max-w-xl p-4">
              <div className="flex items-start gap-2.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white" style={{ background: pending.color }}>{pending.initial}</span>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900">{pending.name}</div>
                  <div className="text-[10px] text-slate-500">{pending.group}</div>
                </div>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                {pending.group === 'Smart Website Builder' || pending.group === 'Cross-Border E-commerce Platform'
                  ? 'Connect your seller account to send products to this store.'
                  : 'Allow Safe Dropship to search and import products from this supplier.'}
              </p>
              <ol className="mt-2 ml-4 list-decimal space-y-1 text-[11px] text-slate-600">
                <li>Press <span className="font-semibold">Open {pending.name} login</span> and sign in to your account.</li>
                <li>Come back to this page and press <span className="font-semibold">Finish install</span>.</li>
              </ol>

              {error && (
                <div className="mt-2 rounded-lg border-2 p-2.5" style={{ borderColor: '#d00000', background: '#fff0f0' }}>
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold" style={{ color: '#d00000' }}>
                    <AlertTriangle className="h-3.5 w-3.5" /> Install not finished
                  </div>
                  <p className="mt-0.5 text-[10.5px] font-semibold" style={{ color: '#d00000' }}>{error}</p>
                </div>
              )}

              {busy ? (
                <div className="mt-3">
                  <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full transition-all duration-150" style={{ width: `${progress}%`, background: 'var(--sd-s)' }} />
                  </div>
                  <p className="mt-1.5 text-[10.5px] text-slate-600">Installing {pending.name}... {progress}%</p>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button onClick={() => openLogin(pending)} className="sd-btn sd-btn-ghost !text-[10.5px]">
                    <ExternalLink className="h-3.5 w-3.5" /> Open {pending.name} login
                  </button>
                  <button onClick={() => finishInstall(pending)} className="sd-btn sd-btn-primary !text-[10.5px] text-white" style={{ background: 'var(--sd-s)' }}>
                    <ArrowUpRight className="h-3.5 w-3.5" /> Finish install
                  </button>
                </div>
              )}

              <p className="mt-3 text-[9.5px] leading-snug text-slate-400">
                A real install needs the official {pending.name} OAuth in your backend. Safe Dropship never asks for customer API keys; authorization happens on the platform’s own secure page.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-2.5">
              <div className="flex rounded-lg bg-slate-100 p-0.5">
                {(['all', 'installed'] as const).map(item => (
                  <button
                    key={item}
                    onClick={() => setTab(item)}
                    className={`rounded-md px-3.5 py-1.5 text-[11px] font-bold capitalize ${tab === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
                  >
                    {item === 'installed' ? `Installed (${count})` : 'All'}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400" />
                <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search apps" className="w-40 bg-transparent text-[11px] text-slate-800 outline-none" />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {tab === 'all' ? (
                <div className="space-y-5">
                  {APP_GROUPS.map(group => {
                    const apps = filtered.filter(app => app.group === group)
                    if (apps.length === 0) return null
                    return (
                      <section key={group}>
                        <div className="mb-2 flex items-center gap-2">
                          <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-500">{group}</h3>
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">{apps.length}</span>
                        </div>
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{apps.map(card)}</div>
                      </section>
                    )
                  })}
                  {filtered.length === 0 && <div className="py-12 text-center text-xs text-slate-500">No app matches “{query}”.</div>}
                </div>
              ) : installedApps.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                  <div className="text-sm font-semibold text-slate-700">No apps installed yet</div>
                  <p className="max-w-sm text-[11px] text-slate-500">Open the All tab and install a marketplace, ERP or AI tool. It is added to your sidebar immediately.</p>
                  <button onClick={() => setTab('all')} className="sd-btn sd-btn-primary mt-1 text-white" style={{ background: 'var(--sd-s)' }}>Browse all apps</button>
                </div>
              ) : (
                <div className="space-y-5">
                  {APP_GROUPS.map(group => {
                    const apps = installedApps.filter(app => app.group === group && (!query || `${app.name} ${app.desc}`.toLowerCase().includes(query.trim().toLowerCase())))
                    if (apps.length === 0) return null
                    return (
                      <section key={group}>
                        <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-500">{group}</h3>
                        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{apps.map(card)}</div>
                      </section>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}

        <div className="border-t border-slate-200 px-4 py-2.5 text-[10px] text-slate-500">
          Safe Dropship never asks for customer API keys. Authorization happens on the supplier’s own secure page.
        </div>
      </div>
    </div>
  )
}
