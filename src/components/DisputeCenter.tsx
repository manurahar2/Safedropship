import { useState } from 'react'
import { AlertTriangle, Camera, FileText, ShieldCheck, Upload, X } from 'lucide-react'

export type DisputeType = 'Damaged Item' | 'Wrong Variant' | 'Lost Parcel' | 'Supplier Invoice Leak'
export type RefundType = 'Full Refund' | 'Partial Refund' | 'Free Re-Shipment'

export interface DisputeTicket {
  id: string
  orderId: string
  issue: DisputeType
  refund: RefundType
  evidence: string[]
  status: 'Open' | 'Under Review' | 'Resolved'
  createdAt: number
}

export default function DisputeCenter({
  open,
  onClose,
  orderId,
  onSubmit,
}: {
  open: boolean
  onClose: () => void
  orderId: string
  onSubmit: (ticket: DisputeTicket) => void
}) {
  const [issue, setIssue] = useState<DisputeType>('Damaged Item')
  const [refund, setRefund] = useState<RefundType>('Full Refund')
  const [evidence, setEvidence] = useState<string[]>([])
  const [note, setNote] = useState('')

  if (!open) return null
  const submit = () => {
    const ticket: DisputeTicket = {
      id: `DSP-${Date.now().toString(36).toUpperCase()}`,
      orderId,
      issue,
      refund,
      evidence,
      status: 'Open',
      createdAt: Date.now(),
    }
    onSubmit(ticket)
    setEvidence([])
    setNote('')
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-navy-950/80 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg glass-card rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-400" />
            <div>
              <div className="font-semibold">Dispute, Refund & Return Center</div>
              <div className="text-[11px] text-slate-400">Order {orderId}</div>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>

        <div className="space-y-4">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-2">Issue type</div>
            <div className="grid grid-cols-2 gap-2">
              {(['Damaged Item', 'Wrong Variant', 'Lost Parcel', 'Supplier Invoice Leak'] as DisputeType[]).map(t => (
                <button key={t} onClick={() => setIssue(t)}
                  className={`px-3 py-2 rounded-lg text-[11px] font-semibold border transition ${issue === t ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-2">Resolution requested</div>
            <div className="grid grid-cols-3 gap-2">
              {(['Full Refund', 'Partial Refund', 'Free Re-Shipment'] as RefundType[]).map(t => (
                <button key={t} onClick={() => setRefund(t)}
                  className={`px-3 py-2 rounded-lg text-[11px] font-semibold border transition ${refund === t ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' : 'bg-navy-800 border-glassborder text-slate-300'}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-2">Evidence (photo / video)</div>
            <button
              onClick={() => setEvidence(prev => [...prev, `evidence-${prev.length + 1}.jpg`])}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border border-glassborder bg-navy-900/60 text-[11px] font-semibold text-slate-200 hover:border-maroon-600/60 transition"
            >
              <Upload className="w-3.5 h-3.5" /> Upload evidence
            </button>
            {evidence.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {evidence.map(e => (
                  <span key={e} className="flex items-center gap-1 px-2 py-0.5 rounded bg-navy-800 border border-glassborder text-[10px] text-slate-300">
                    <Camera className="w-3 h-3" /> {e}
                  </span>
                ))}
              </div>
            )}
          </div>

          <label className="block">
            <span className="text-[10px] uppercase tracking-wide text-slate-500">Notes (optional)</span>
            <textarea value={note} onChange={e => setNote(e.target.value)} rows={3}
              className="mt-1 w-full bg-navy-950/70 border border-glassborder rounded-lg px-3 py-2 text-sm outline-none placeholder-slate-500"
              placeholder="Describe what happened…" />
          </label>

          <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 text-[11px] text-emerald-300 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            Escrow protects your funds until the dispute is resolved. SafeDropship mediates with the supplier in the supplier's native language.
          </div>

          <div className="flex gap-2">
            <button onClick={submit} className="flex-1 maroon-btn text-white py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2">
              <FileText className="w-4 h-4" /> Open dispute ticket
            </button>
            <button onClick={onClose} className="px-4 py-2.5 rounded-lg border border-glassborder text-sm font-semibold hover:bg-white/5">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function DisputeBadge({ count }: { count: number }) {
  if (!count) return null
  return (
    <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[9px] font-bold text-amber-400">
      {count} open
    </span>
  )
}