import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PaymentGatewayConfig from '../components/PaymentGatewayConfig'
import ReviewsModeration from '../components/ReviewsModeration'
import { fetchDisputeTickets } from '../data/supabaseSync'
import { Shield, Users, CheckCircle2, X, Sliders, Wallet, TrendingUp, Store, AlertTriangle } from 'lucide-react'

export default function AdminPanel({ notify }: { notify?: (m: string) => void } = {}) {
  const [toast, setToast] = useState('')
  const notifyFn = notify ?? ((m: string) => { setToast(m); window.setTimeout(() => setToast(''), 2600) })
  const navigate = useNavigate()
  const [commission, setCommission] = useState<number>(() => {
    try { const v = window.localStorage.getItem('safedropship.admin.commission'); return v ? Number(v) : 8.5 } catch { return 8.5 }
  })
  const [suppliers, setSuppliers] = useState<{ id: string; name: string; verified: boolean; status: 'active' | 'suspended' }[]>(() => {
    try {
      const raw = window.localStorage.getItem('safedropship.admin.suppliers')
      if (raw) return JSON.parse(raw)
    } catch { /* ignore */ }
    return [
      { id: 'sup-1', name: 'Shenzhen VoltTech Factory', verified: true, status: 'active' as 'active' | 'suspended' },
      { id: 'sup-2', name: 'CJ Direct · Yiwu Hub', verified: true, status: 'active' as 'active' | 'suspended' },
      { id: 'sup-3', name: 'Guangzhou FitLine Co.', verified: false, status: 'active' as 'active' | 'suspended' },
      { id: 'sup-4', name: 'Tiruppur Knit Cluster', verified: true, status: 'suspended' as 'active' | 'suspended' },
    ]
  })

  useEffect(() => {
    try { window.localStorage.setItem('safedropship.admin.commission', String(commission)) } catch { /* ignore */ }
  }, [commission])
  useEffect(() => {
    try { window.localStorage.setItem('safedropship.admin.suppliers', JSON.stringify(suppliers)) } catch { /* ignore */ }
  }, [suppliers])

  const toggleSupplier = (id: string, action: 'approve' | 'suspend') => {
    setSuppliers(prev =>
      prev.map(s =>
        s.id === id
          ? { ...s, verified: action === 'approve' ? true : s.verified, status: action === 'suspend' ? 'suspended' : 'active' }
          : s,
      ),
    )
    notifyFn(action === 'approve' ? 'Supplier approved & verified' : 'Supplier suspended')
  }

  const [disputeTickets, setDisputeTickets] = useState<{ id: string; orderId: string; issue: string; refund: string; status: string }[]>(() => {
    try { const raw = window.localStorage.getItem('safedropship.disputes'); if (raw) return JSON.parse(raw) } catch { /* ignore */ }
    return []
  })
  useEffect(() => {
    let cancelled = false
    fetchDisputeTickets().then(remote => {
      if (cancelled || !remote) return
      setDisputeTickets(remote as any)
    })
    return () => { cancelled = true }
  }, [])

  const users = [
    { name: 'Aarav Mehta', plan: 'Pro', status: 'Active', gmv: '$12,480' },
    { name: 'Sarah Chen', plan: 'Advanced', status: 'Active', gmv: '$8,210' },
    { name: 'Diego Ruiz', plan: 'Basic', status: 'Active', gmv: '$1,940' },
    { name: 'Priya Nair', plan: 'Enterprise', status: 'Active', gmv: '$64,200' },
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Shield className="w-6 h-6 text-maroon-500" /> Owner Admin Master Control Panel</h1>
          <p className="text-sm text-slate-400 mt-1">Platform oversight · users, subscriptions, suppliers, commission & GMV ledger</p>
        </div>
        <button onClick={() => navigate('/dashboard')} className="px-3 py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5">Back to workspace</button>
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <Stat label="Registered users" value="1,284" note="+42 this week" />
        <Stat label="Active subscriptions" value="312" note="Pro 128 · Adv 96 · Ent 12" />
        <Stat label="Platform GMV" value="$1.24M" note="Last 30 days" />
        <Stat label="Wallet balance" value="$48,210" note="Escrow held $12,400" />
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-3 flex items-center gap-2"><Sliders className="w-4 h-4 text-maroon-500" /> Platform commission rate</div>
        <div className="flex items-center gap-4">
          <input type="range" min={0} max={25} step={0.5} value={commission} onChange={e => setCommission(Number(e.target.value))} className="flex-1 accent-maroon-600" />
          <span className="text-2xl font-extrabold text-maroon-500 w-16 text-right">{commission.toFixed(1)}%</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-2">Applied to every marketplace sale. Changes take effect on next payout cycle.</p>
      </div>

      <div className="glass-card rounded-xl overflow-x-auto">
        <div className="p-4 font-semibold border-b border-glassborder flex items-center gap-2"><Users className="w-4 h-4 text-maroon-500" /> Registered users & subscription plans</div>
        <table className="w-full text-sm min-w-[600px]">
          <thead><tr className="text-left text-slate-400 bg-navy-900/50"><th className="p-4">User</th><th className="p-4">Plan</th><th className="p-4">Status</th><th className="p-4">30d GMV</th></tr></thead>
          <tbody>
            {users.map(u => (
              <tr key={u.name} className="border-t border-glassborder">
                <td className="p-4 font-medium">{u.name}</td>
                <td className="p-4"><span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slateblue-600/20 text-slateblue-500">{u.plan}</span></td>
                <td className="p-4 text-emerald-400 text-xs font-semibold">{u.status}</td>
                <td className="p-4 font-semibold">{u.gmv}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="glass-card rounded-xl overflow-x-auto">
        <div className="p-4 font-semibold border-b border-glassborder flex items-center gap-2"><Store className="w-4 h-4 text-maroon-500" /> Supplier approval / verification toggles</div>
        <table className="w-full text-sm min-w-[600px]">
          <thead><tr className="text-left text-slate-400 bg-navy-900/50"><th className="p-4">Supplier</th><th className="p-4">Verified</th><th className="p-4">Status</th><th className="p-4">Actions</th></tr></thead>
          <tbody>
            {suppliers.map(s => (
              <tr key={s.id} className="border-t border-glassborder">
                <td className="p-4 font-medium">{s.name}</td>
                <td className="p-4">{s.verified ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <X className="w-4 h-4 text-amber-400" />}</td>
                <td className="p-4"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${s.status === 'active' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>{s.status}</span></td>
                <td className="p-4 flex gap-2">
                  <button onClick={() => toggleSupplier(s.id, 'approve')} className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-[10px] font-bold hover:bg-emerald-500/25">Approve</button>
                  <button onClick={() => toggleSupplier(s.id, 'suspend')} className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-400 text-[10px] font-bold hover:bg-red-500/25">Suspend</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="glass-card rounded-xl p-5">
        <div className="font-semibold mb-3 flex items-center gap-2"><Wallet className="w-4 h-4 text-maroon-500" /> Live GMV / wallet ledger</div>
        <div className="space-y-2 text-[12px]">
          {[
            { t: 'Today GMV', v: '$42,180', c: 'text-emerald-400' },
            { t: 'Pending escrow', v: '$12,400', c: 'text-amber-400' },
            { t: 'Released to suppliers', v: '$29,780', c: 'text-slate-200' },
            { t: 'Platform fees (8.5%)', v: '$3,585', c: 'text-maroon-500' },
          ].map(row => (
            <div key={row.t} className="flex justify-between border-b border-glassborder/60 py-1.5">
              <span className="text-slate-400">{row.t}</span>
              <span className={`font-bold ${row.c}`}>{row.v}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 text-[10px] text-slate-400">
          <TrendingUp className="w-3 h-3 text-emerald-400" /> Ledger syncs every 60s · export CSV available
        </div>
      </div>
      <ReviewsModeration notify={notifyFn} />
      <PaymentGatewayConfig notify={notifyFn} />

      {disputeTickets.length > 0 && (
        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold mb-3 flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-400" /> Dispute tickets ({disputeTickets.length})</div>
          <div className="space-y-2 text-xs">
            {disputeTickets.map(t => (
              <div key={t.id} className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-navy-900/50 border border-glassborder">
                <span className="font-semibold">{t.id}</span>
                <span className="text-slate-400">Order {t.orderId}</span>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/40 font-bold">{t.issue}</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 font-bold">{t.refund}</span>
                <span className="ml-auto text-slate-500">{t.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 px-4 py-3 rounded-xl bg-navy-800 border border-emerald-500/40 shadow-2xl text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {toast}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="glass-card rounded-xl p-4">
      <div className="text-[10px] uppercase tracking-wide text-slate-400">{label}</div>
      <div className="text-2xl font-extrabold mt-1.5">{value}</div>
      <div className="text-[10.5px] text-slate-400 mt-1">{note}</div>
    </div>
  )
}