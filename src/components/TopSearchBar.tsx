import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Sparkles } from 'lucide-react'

/**
 * The dashboard's first widget: a big yellow search that scans all five suppliers
 * and shows results strictly cheapest-first. Submitting opens the results page
 * with the keyword in the URL, so back/forward and refresh keep the search.
 */
export default function TopSearchBar({ initialQuery = '' }: { initialQuery?: string }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState(initialQuery)

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const next = query.trim()
    navigate(`/search${next ? `?q=${encodeURIComponent(next)}` : ''}`)
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-2xl border-2 border-yellow-400 bg-yellow-400 p-3 shadow-[0_10px_40px_-12px_rgba(250,204,21,0.65)] sm:p-4"
    >
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-yellow-950">
        <Sparkles className="h-3.5 w-3.5" /> Sourcing engine · lowest price first
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex flex-1 items-center gap-2 rounded-xl border-2 border-yellow-600/60 bg-white px-3 py-2.5">
          <Search className="h-5 w-5 shrink-0 text-yellow-700" />
          <input
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Search any product (e.g., Christmas reindeer) — Instantly find the LOWEST price across CJ, AliExpress, Alibaba, 1688 & DSers..."
            aria-label="Search any product"
            className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:font-medium placeholder:text-slate-500"
          />
        </div>
        <button
          type="submit"
          className="flex items-center justify-center gap-2 rounded-xl bg-yellow-950 px-6 py-2.5 text-sm font-extrabold text-yellow-300 transition hover:bg-black sm:px-8"
        >
          <Search className="h-4 w-4" /> Search lowest price
        </button>
      </div>
    </form>
  )
}
