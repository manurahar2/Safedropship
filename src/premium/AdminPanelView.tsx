import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle, CheckCircle2, Loader2, Plug, RefreshCw, ShieldCheck, ShoppingBag,
  Store, Users, Wallet, X,
} from 'lucide-react'
import { usePremium } from './context'
import { useStoreConnections } from './storeConnections'
import { AMAZON_MARKETPLACES } from './amazon'
import { isOwnerAccount, listCustomers, type AdminCustomer } from '../data/adminService'

/**
 * The owner console as a dashboard section: first item in the sidebar, above
 * Home. It shows the real account list (server-authorised, owner only), the
 * stores connected to this account, the Amazon SP-API status per marketplace
 * and the platform controls that are actually stored.
 */

const COMMISSION_KEY = 'safedropship.admin.commission'
const SUPPLIERS_KEY = 'safedropship.admin.suppliers'

type Supplier = { id: string; name: string; verified: boolean; status: 'active' | 'suspended' }

const DEFAULT_SUPPLIERS: Supplier[] = [
  { id: 'sup-1', name: 'Shenzhen VoltTech Factory', verified: true, status: 'active' },
  { id: 'sup-2', name: 'CJ Direct · Yiwu Hub', verified: true, status: 'active' },
  { id: 'sup-3', name: 'Guangzhou FitLine Co.', verified: false, status: 'active' },
  { id: 'sup-4', name: 'Tiruppur Knit Cluster', verified: true, status: 'suspended' },
]

function readCommission(): number {
  try {
    const raw = window.localStorage.getItem(COMMISSION_KEY)
    return raw ? Number(raw) : 8.5
  } catch {
    return 8.5
  }
}

function isSupplier(value: unknown): value is Supplier {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.id === 'string' && row.id.length > 0
    && typeof row.name === 'string' && row.name.length > 0
    && typeof row.verified === 'boolean'
    && (row.status === 'active' || row.status === 'suspended')
}

function readSuppliers(): Supplier[] {
  try {
    const raw = window.localStorage.getItem(SUPPLIERS_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      /* Only a stored array of well-formed suppliers replaces the roster; anything
         else (object, string, half-written rows) falls back to the defaults. */
      if (Array.isArray(parsed)) {
        const rows = parsed.filter(isSupplier)
        if (rows.length) return rows
      }
    }
  } catch {
    /* storage disabled or malformed JSON: fall back to the default roster */
  }
  return DEFAULT_SUPPLIERS
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="sd-card p-3.5">
      <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-extrabold text-slate-900">{value}</div>
      <div className="mt-0.5 text-[9.5px] text-slate-500">{note}</div>
    </div>
  )
}

export default function AdminPanelView() {
  const { notify, openStoreCenter, go, user, openAuth } = usePremium()
  const { stores } = useStoreConnections()
  const isOwner = isOwnerAccount(user?.email, user?.role)
  const [customers, setCustomers] = useState<AdminCustomer[]>([])
  const [loading, setLoading] = useState(isOwner)
  const [error, setError] = useState('')
  const [commission, setCommission] = useState<number>(readCommission)
  const [suppliers, setSuppliers] = useState<Supplier[]>(readSuppliers)

  const load = useCallback(async () => {
    /* Any other sign-in never reaches the owner API, so no 403 is triggered. */
    if (!isOwner) {
      setCustomers([])
      setError('')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const result = await listCustomers()
      setCustomers(result.customers)
    } catch (err) {
      setCustomers([])
      setError(err instanceof Error ? err.message : 'The owner console could not load the account list.')
    } finally {
      setLoading(false)
    }
  }, [isOwner])

  useEffect(() => {
    const timer = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  useEffect(() => {
    if (!isOwner) return
    try { window.localStorage.setItem(COMMISSION_KEY, String(commission)) } catch { /* ignore */ }
  }, [commission, isOwner])

  useEffect(() => {
    if (!isOwner) return
    try { window.localStorage.setItem(SUPPLIERS_KEY, JSON.stringify(suppliers)) } catch { /* ignore */ }
  }, [suppliers, isOwner])

  const toggleSupplier = (id: string, action: 'approve' | 'suspend') => {
    setSuppliers(previous => previous.map(supplier => (
      supplier.id === id
        ? {
          ...supplier,
          verified: action === 'approve' ? true : supplier.verified,
          status: action === 'suspend' ? 'suspended' : 'active',
        }
        : supplier
    )))
    notify(action === 'approve' ? 'Supplier approved and verified' : 'Supplier suspended')
  }

  if (!isOwner) {
    return (
      <div className="mx-auto max-w-lg pt-10">
        <div className="sd-card p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
            <ShieldCheck className="h-6 w-6 text-slate-400" />
          </span>
          <h1 className="mt-3 text-lg font-extrabold text-slate-900">Admin Panel is owner-only</h1>
          <p className="mx-auto mt-1.5 max-w-sm text-[11.5px] leading-relaxed text-slate-500">
            This console lists every account, the connected stores and the platform controls, so it opens only with the site owner's sign-in.
            {user ? ` You are signed in as ${user.email || user.name}.` : ''}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              onClick={() => go('home')}
              className="sd-btn sd-btn-primary text-white"
              style={{ background: 'var(--sd-s)' }}
            >
              Back to dashboard
            </button>
            {!user && (
              <button onClick={() => openAuth('login')} className="sd-btn sd-btn-ghost">Owner sign-in</button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const blocked = customers.filter(customer => customer.isBlocked).length
  const amazonStores = stores.filter(store => store.platformId.startsWith('amazon-'))
  const activeSuppliers = suppliers.filter(supplier => supplier.status === 'active').length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-[color:var(--sd-s)]" /> Admin Panel
          </h1>
          <p className="text-[11.5px] text-slate-500">
            Owner-only oversight: user accounts, connected stores, Amazon SP-API status and platform controls.
          </p>
        </div>
        <button
          onClick={() => { void load() }}
          className="sd-btn sd-btn-ghost !py-1.5 !text-[10.5px]"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} /> Refresh accounts
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="User accounts" value={loading ? '—' : error ? '—' : String(customers.length)} note={error ? 'Owner sign-in required' : `${blocked} blocked`} />
        <Stat label="Connected stores" value={String(stores.length)} note={stores.length ? 'Synced to this account' : 'No store connected yet'} />
        <Stat label="Amazon SP-API" value={String(amazonStores.length)} note={amazonStores.length ? 'Marketplace(s) authorized' : 'Not connected yet'} />
        <Stat label="Active suppliers" value={String(activeSuppliers)} note={`of ${suppliers.length} on the roster`} />
      </div>

      {/* Users */}
      <section className="sd-card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3.5 py-2.5">
          <Users className="h-4 w-4 text-[color:var(--sd-s)]" />
          <h2 className="text-sm font-extrabold text-slate-900">Users</h2>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-500">Owner only</span>
          <span className="ml-auto text-[10px] text-slate-500">{loading ? 'Loading…' : `${customers.length} account(s)`}</span>
        </div>

        {error && (
          <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[10.5px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="flex-1">{error} The customer list is served only to the owner account; everything else on this page still works.</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[11px]">
            <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Account</th>
                <th className="px-3 py-2">Provider</th>
                <th className="px-3 py-2">Plan</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Joined</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr>
              )}
              {!loading && customers.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-500">{error ? 'No customer list available for this session.' : 'No accounts yet.'}</td></tr>
              )}
              {customers.map(customer => (
                <tr key={customer.uid} className="border-t border-slate-100">
                  <td className="px-3 py-2">
                    <div className="font-semibold text-slate-900">{customer.name}</div>
                    <div className="text-[10px] text-slate-500">{customer.email || '—'}</div>
                  </td>
                  <td className="px-3 py-2 capitalize text-slate-600">{customer.provider || 'password'}</td>
                  <td className="px-3 py-2 capitalize text-slate-600">{customer.plan}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${customer.isBlocked ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                      {customer.isBlocked ? 'Blocked' : 'Active'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-[10px] text-slate-500">{customer.createdAt ? new Date(customer.createdAt).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Connected stores */}
        <section className="sd-card p-3.5">
          <div className="mb-2 flex items-center gap-2">
            <Store className="h-4 w-4 text-[color:var(--sd-s)]" />
            <h2 className="text-sm font-extrabold text-slate-900">Connected stores</h2>
            <button onClick={() => go('stores')} className="ml-auto text-[10px] font-bold text-[color:var(--sd-s)]">Open stores</button>
          </div>
          {stores.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-3 text-[10.5px] leading-snug text-slate-500">
              No store is connected to this account yet. Connect one from Apps &amp; Integrations and it appears here with its region and status.
            </p>
          ) : (
            <div className="space-y-1.5">
              {stores.map(store => (
                <div key={store.platformId} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-slate-900 text-[9px] font-bold text-white">
                    {store.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-slate-900">{store.name}</div>
                    <div className="truncate text-[9px] text-slate-500">{store.region} · {store.url || store.platformId}</div>
                  </div>
                  <span className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-bold ${store.oauth ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {store.oauth ? 'OAuth' : store.status || 'Connected'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Amazon SP-API */}
        <section className="sd-card p-3.5">
          <div className="mb-2 flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[color:var(--sd-s)]" />
            <h2 className="text-sm font-extrabold text-slate-900">Amazon SP-API</h2>
            <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-500">Server-held keys</span>
          </div>
          <div className="space-y-1.5">
            {AMAZON_MARKETPLACES.map(marketplace => {
              const connected = stores.some(store => store.platformId === `amazon-${marketplace.id}`)
              return (
                <div key={marketplace.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-slate-900">{marketplace.label}</div>
                    <div className="text-[9px] text-slate-500">{marketplace.host}</div>
                  </div>
                  <span className={`rounded-full px-1.5 py-0.5 text-[8.5px] font-bold ${connected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                    {connected ? 'Connected' : 'Not connected'}
                  </span>
                </div>
              )
            })}
          </div>
          <button
            onClick={() => openStoreCenter('amazon')}
            className="sd-btn sd-btn-primary mt-2.5 w-full text-white"
            style={{ background: 'var(--sd-s)' }}
          >
            <Plug className="h-3.5 w-3.5" /> 1-Click Amazon Connect
          </button>
          <p className="mt-1.5 text-[9px] leading-snug text-slate-500">
            The LWA client id, secret and refresh token stay in the server environment. Connect checks them with Amazon and reports Connected.
          </p>
        </section>
      </div>

      {/* Platform controls */}
      <section className="sd-card p-3.5">
        <div className="mb-3 flex items-center gap-2">
          <Wallet className="h-4 w-4 text-[color:var(--sd-s)]" />
          <h2 className="text-sm font-extrabold text-slate-900">Platform controls</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[10.5px] font-bold text-slate-600">Commission rate</span>
          <input
            type="range"
            min={0}
            max={25}
            step={0.5}
            value={commission}
            onChange={event => setCommission(Number(event.target.value))}
            className="min-w-[180px] flex-1 accent-[color:var(--sd-s)]"
          />
          <span className="w-14 text-right text-lg font-extrabold text-[color:var(--sd-s)]">{commission.toFixed(1)}%</span>
        </div>
        <p className="mt-1 text-[9.5px] text-slate-500">Applied to marketplace payouts. Stored in this browser until the payout service reads it.</p>

        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[520px] text-left text-[11px]">
            <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-500">
              <tr><th className="px-3 py-2">Supplier</th><th className="px-3 py-2">Verified</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr>
            </thead>
            <tbody>
              {suppliers.map(supplier => (
                <tr key={supplier.id} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-semibold text-slate-900">{supplier.name}</td>
                  <td className="px-3 py-2">
                    {supplier.verified
                      ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      : <X className="h-3.5 w-3.5 text-amber-500" />}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${supplier.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {supplier.status}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1.5">
                      <button onClick={() => toggleSupplier(supplier.id, 'approve')} className="rounded-md border border-emerald-300 px-2 py-0.5 text-[9px] font-bold text-emerald-700 hover:bg-emerald-50">Approve</button>
                      <button onClick={() => toggleSupplier(supplier.id, 'suspend')} className="rounded-md border border-rose-300 px-2 py-0.5 text-[9px] font-bold text-rose-700 hover:bg-rose-50">Suspend</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
