import { Loader2, Lock, Sparkles, X } from 'lucide-react'
import { PLANS, limitLabel, type PlanId } from '../data/planService'

export default function UpgradeModal({
  open,
  reason,
  currentPlanId,
  saving,
  message,
  onClose,
  onSelect,
}: {
  open: boolean
  reason: string
  currentPlanId: PlanId
  saving: boolean
  message: string
  onClose: () => void
  onSelect: (planId: PlanId) => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 lg:p-6" onClick={onClose}>
      <div
        className="glass-card rounded-2xl w-full max-w-6xl max-h-[92vh] overflow-y-auto"
        onClick={event => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-maroon-500 font-bold flex items-center gap-1.5">
              <Lock className="w-3 h-3" /> Plan limit reached
            </div>
            <h3 className="text-xl font-bold mt-1">Upgrade to unlock this</h3>
            <p className="text-xs text-slate-400 mt-1">{reason || 'This feature is not included in your current plan.'}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-white/10" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-5 pt-4">
          <div className="flex flex-wrap gap-2 text-[10px] text-slate-400">
            <span className="px-2 py-0.5 rounded-full border border-glassborder bg-navy-900/60">Limits are enforced by your account plan</span>
            <span className="px-2 py-0.5 rounded-full border border-glassborder bg-navy-900/60">Plan saved to Firestore</span>
          </div>
        </div>

        <div className="p-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {PLANS.map(plan => {
            const current = plan.id === currentPlanId
            return (
              <div
                key={plan.id}
                className={`rounded-xl border p-4 flex flex-col ${current ? 'border-emerald-500/50 bg-emerald-500/5' : plan.id === 'premium' ? 'border-maroon-600/60 bg-maroon-700/10' : 'border-glassborder bg-navy-900/50'}`}
              >
                <div className="flex items-center gap-1.5">
                  <div className="text-sm font-bold">{plan.name}</div>
                  {current && <span className="ml-auto text-[9px] font-bold uppercase tracking-wide text-emerald-400">Current</span>}
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-extrabold">${plan.price}</span>
                  <span className="text-[10px] text-slate-400">/mo</span>
                </div>
                <div className="text-[10px] text-slate-400 mt-1 leading-relaxed">{plan.tagline}</div>
                <div className="mt-3 space-y-1 text-[10.5px] text-slate-300 flex-1">
                  <div>{limitLabel(plan.maxStores)} store{plan.maxStores === 1 ? '' : 's'}</div>
                  <div>{limitLabel(plan.maxOrdersPerMonth)} orders / month</div>
                  <div>{limitLabel(plan.maxProducts)} products</div>
                  <div>{plan.autoSyncMinutes === null ? 'Auto-sync locked' : `Sync every ${plan.autoSyncMinutes >= 60 ? `${plan.autoSyncMinutes / 60}h` : `${plan.autoSyncMinutes}m`}`}</div>
                  <div>{plan.max3plWarehouses === 0 ? '3PL routing locked' : `${plan.max3plWarehouses === 999 ? 'Unlimited' : plan.max3plWarehouses} 3PL warehouse${plan.max3plWarehouses === 1 ? '' : 's'}`}</div>
                  <div>{plan.seats} team seat{plan.seats === 1 ? '' : 's'}</div>
                </div>
                <button
                  onClick={() => onSelect(plan.id)}
                  disabled={current || saving}
                  className={`mt-3 w-full py-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 ${current ? 'border border-glassborder text-slate-500' : 'maroon-btn text-white'} disabled:opacity-60`}
                >
                  {current ? 'Active plan' : <><Sparkles className="w-3 h-3" /> Switch to {plan.name}</>}
                </button>
              </div>
            )
          })}
        </div>

        <div className="px-5 pb-5 flex flex-wrap items-center gap-3">
          {saving && <span className="flex items-center gap-1.5 text-[11px] text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving your plan…</span>}
          {message && <span className="text-[11px] text-emerald-400">{message}</span>}
          <button onClick={onClose} className="ml-auto px-3 py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5">Keep current plan</button>
        </div>
      </div>
    </div>
  )
}
