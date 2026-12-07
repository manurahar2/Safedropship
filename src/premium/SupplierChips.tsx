import { Check, CircleHelp, Zap } from 'lucide-react'
import { usePremium } from './context'
import { SOURCING_SUPPLIERS } from './suppliers'
import type { SupplierId } from './catalog'

/**
 * The supplier source row that sits beside the search bar.
 *
 * Live sources filter the results. A source the app cannot read says exactly why
 * — in the same place a seller would choose it — instead of showing products that
 * do not exist.
 */
export default function SupplierChips({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const { supplierFilter, setSupplierFilter, openInfo, view, go } = usePremium()
  const dark = tone === 'dark'

  const pick = (id: SupplierId, live: boolean, note: string) => {
    if (!live) {
      openInfo(`${id} is not read live`, [
        note,
        'The live search still reads AliExpress, Alibaba, Made-in-China and Banggood. Nothing is invented for the other suppliers.',
      ])
      return
    }
    setSupplierFilter(supplierFilter === id ? 'all' : id)
    if (view !== 'search') go('search')
  }

  const base = dark
    ? 'border-white/20 bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
    : 'border-[color:var(--sd-line)] bg-white text-slate-600 hover:bg-slate-50'
  const active = dark
    ? 'border-white bg-white text-[color:var(--sd-p)] shadow-sm'
    : 'border-[color:var(--sd-s)] bg-[color:var(--sd-s)] text-white shadow-sm'

  return (
    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overscroll-x-contain py-1">
      <span className={`shrink-0 pr-1 text-[9.5px] font-bold uppercase tracking-[0.16em] ${dark ? 'text-white/50' : 'text-slate-400'}`}>
        Sources
      </span>
      <button
        type="button"
        onClick={() => { setSupplierFilter('all'); if (view !== 'search') go('search') }}
        aria-pressed={supplierFilter === 'all'}
        className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${supplierFilter === 'all' ? active : base}`}
      >
        All suppliers
      </button>
      {SOURCING_SUPPLIERS.map(entry => {
        const selected = supplierFilter === entry.id
        return (
          <button
            key={entry.id}
            type="button"
            onClick={() => pick(entry.id, entry.live, entry.note)}
            aria-pressed={selected}
            title={entry.live ? `Read live from ${entry.label}` : `${entry.label} — ${entry.note}`}
            className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${selected ? active : base} ${entry.live ? '' : dark ? 'opacity-70' : 'opacity-80'}`}
          >
            {entry.live ? <Zap className="h-3 w-3" /> : <CircleHelp className="h-3 w-3" />}
            {entry.label}
            {selected && <Check className="h-3 w-3" />}
          </button>
        )
      })}
      <span className={`shrink-0 pl-1 text-[10px] ${dark ? 'text-white/45' : 'text-slate-400'}`}>
        ⚡ live read · sites that block bots are read through the public search index
      </span>
    </div>
  )
}
