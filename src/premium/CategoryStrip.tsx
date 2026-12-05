import { COLLECTIONS } from './catalog'
import { usePremium } from './context'

/**
 * The white collection strip that sits between the header and the workspace.
 * Clicking an item filters the catalogue and scrolls the trending grid into view.
 */
export default function CategoryStrip() {
  const { collection, setCollection, go, query, setQuery } = usePremium()

  const pick = (next: typeof collection) => {
    setCollection(next)
    go('home')
    window.setTimeout(() => document.getElementById('trending')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  const items = [...COLLECTIONS.map(item => ({ id: item.id, label: item.label })), { id: 'all' as const, label: 'View All' }]

  return (
    <div className="relative z-40 border-b bg-white shadow-sm" style={{ borderColor: 'var(--sd-line)' }}>
      <div className="mx-auto flex w-full max-w-[1700px] items-center gap-1 overflow-x-auto overscroll-x-contain px-3 no-scrollbar lg:px-5">
        {items.map(item => {
          const active = collection === item.id
          return (
            <button
              key={item.id}
              onClick={() => pick(item.id)}
              title={COLLECTIONS.find(entry => entry.id === item.id)?.blurb ?? 'Show the complete product catalogue'}
              className={`sd-cat shrink-0 px-3 ${active ? 'sd-cat-active' : ''}`}
            >
              {item.label}
            </button>
          )
        })}
        {query && (
          <button
            onClick={() => { setQuery(''); setCollection('all') }}
            className="ml-auto flex shrink-0 items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
          >
            Searching “{query.slice(0, 24)}{query.length > 24 ? '…' : ''}” · Clear
          </button>
        )}
      </div>
    </div>
  )
}
