import { ShieldCheck, Sparkles } from 'lucide-react'

/** "Ultra Premium Dropshipping • Zero Account Risk" badge for auth and store modals. */
export default function TrustBadge({ tone = 'dark' }: { tone?: 'dark' | 'light' }) {
  const dark = tone === 'dark'
  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-lg border px-2.5 py-1.5 text-center text-[9.5px] font-bold uppercase tracking-[0.1em] ${
        dark ? 'border-amber-300/35 bg-amber-300/10 text-amber-100' : 'border-amber-200 bg-amber-50 text-amber-800'
      }`}
    >
      <span className="inline-flex items-center gap-1"><Sparkles className="h-3 w-3" /> Ultra Premium Dropshipping</span>
      <span className={dark ? 'text-amber-300/70' : 'text-amber-500'}>•</span>
      <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3 w-3" /> Zero Account Risk</span>
    </div>
  )
}
