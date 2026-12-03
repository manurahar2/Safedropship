import { Filter, Package, Boxes } from 'lucide-react'

export type MoqMode = 'all' | 'single' | 'bulk'

const MOQ_MODES: { id: MoqMode; label: string; desc: string }[] = [
  { id: 'all', label: 'All MOQ', desc: 'Every supplier & product' },
  { id: 'single', label: 'Single Piece (MOQ 1)', desc: 'Order just 1 piece, zero minimum' },
  { id: 'bulk', label: 'Bulk / Wholesale (MOQ 10+ / 50+ / 100+)', desc: 'Factory tiers & volume discounts' },
]

export default function MOQFilter({
  value,
  onChange,
  compact = false,
}: {
  value: MoqMode
  onChange: (mode: MoqMode) => void
  compact?: boolean
}) {
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? '' : 'p-2 rounded-xl border border-glassborder bg-navy-900/40'}`}>
      {!compact && (
        <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] text-slate-500 pr-1">
          <Filter className="w-3 h-3" /> Order Qty / MOQ
        </span>
      )}
      {MOQ_MODES.map(mode => {
        const active = value === mode.id
        const Icon = mode.id === 'single' ? Package : mode.id === 'bulk' ? Boxes : Filter
        return (
          <button
            key={mode.id}
            onClick={() => onChange(mode.id)}
            title={mode.desc}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
              active
                ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50'
                : 'bg-navy-800 border-glassborder text-slate-300 hover:border-slate-500/60'
            }`}
          >
            <Icon className="w-3 h-3" /> {mode.label}
          </button>
        )
      })}
    </div>
  )
}