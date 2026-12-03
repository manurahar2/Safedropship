import { ShieldCheck, Package } from 'lucide-react'

export type ParcelSize = 'small' | 'medium' | 'large'

function repackFee(size: ParcelSize) {
  return size === 'small' ? 0.5 : 1.0
}

export default function BlindRepackToggle({
  enabled,
  onChange,
  size = 'small',
  label = 'Route via SafeDropship 3PL Prep Warehouse ($0.50–$1.00/parcel) — Strip supplier box, logo & invoices, repack in 100% neutral unbranded box with clean compliant tracking',
}: {
  enabled: boolean
  onChange: (v: boolean) => void
  size?: ParcelSize
  label?: string
}) {
  const fee = repackFee(size)
  return (
    <div className={`rounded-xl border p-3.5 transition ${enabled ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-glassborder bg-navy-900/50'}`}>
      <div className="flex items-start gap-3">
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${enabled ? 'bg-emerald-500/20' : 'bg-navy-800'}`}>
          <ShieldCheck className={`w-5 h-5 ${enabled ? 'text-emerald-400' : 'text-slate-400'}`} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-maroon-500" /> SafeDropship 3PL Blind Re-Packaging Shield
            </div>
            <button
              onClick={() => onChange(!enabled)}
              className={`relative w-11 h-6 rounded-full transition shrink-0 ${enabled ? 'bg-emerald-500' : 'bg-slate-600'}`}
              aria-label="Toggle blind repack"
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${enabled ? 'left-5' : 'left-0.5'}`} />
            </button>
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{label}</p>
          {enabled && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px]">
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold">
                +${fee.toFixed(2)} / parcel ({size} parcel)
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold">
                100% Blind-Verified • Amazon/eBay/Etsy Safe
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}