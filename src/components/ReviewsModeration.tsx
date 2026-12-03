import { useEffect, useState } from 'react'
import { CheckCircle2, EyeOff, Loader2, ShieldCheck, Star, Trash2, XCircle } from 'lucide-react'
import {
  currentReviewer,
  deleteReview,
  fetchModerationQueue,
  isReviewModerator,
  setReviewStatus,
  type Review,
  type ReviewFailure,
  type ReviewStatus,
} from '../data/reviewsService'
import type { SupabaseSession } from '../data/authService'

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
const statusChip: Record<ReviewStatus, string> = {
  pending: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
  approved: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
  hidden: 'bg-slate-500/15 text-slate-300 border-slate-500/40',
}

function Stars({ value }: { value: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(star => (
        <Star key={star} className={`w-3.5 h-3.5 ${star <= value ? 'text-amber-400 fill-amber-400' : 'text-slate-600'}`} />
      ))}
    </span>
  )
}

const ROLE_SQL = `update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
 where email = 'owner@your-domain.com';`

export default function ReviewsModeration({ notify }: { notify: (m: string) => void }) {
  const [session, setSession] = useState<SupabaseSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [failure, setFailure] = useState<ReviewFailure | null>(null)
  const [reviews, setReviews] = useState<Review[]>([])
  const [filter, setFilter] = useState<'pending' | 'approved' | 'hidden' | 'all'>('pending')
  const [busyId, setBusyId] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const activeSession = await currentReviewer()
      if (cancelled) return
      setSession(activeSession)
      if (!activeSession || !isReviewModerator(activeSession)) {
        setLoading(false)
        return
      }
      const queue = await fetchModerationQueue(activeSession)
      if (cancelled) return
      if (queue.ok) setReviews(queue.data)
      else setFailure(queue.error)
      setLoading(false)
    }
    void load()
    return () => { cancelled = true }
  }, [])

  const moderate = async (review: Review, status: ReviewStatus) => {
    if (!session) return
    setBusyId(review.id)
    const result = await setReviewStatus(session, review.id, status)
    if (result.ok) {
      setReviews(prev => prev.map(item => (item.id === review.id ? result.data : item)))
      notify(status === 'approved' ? `Review by ${review.author_name} approved` : `Review by ${review.author_name} hidden`)
    } else {
      notify(result.error.message)
    }
    setBusyId('')
  }

  const remove = async (review: Review) => {
    if (!session) return
    if (!window.confirm(`Delete the review from ${review.author_name} permanently?`)) return
    setBusyId(review.id)
    const result = await deleteReview(session, review.id)
    if (result.ok) {
      setReviews(prev => prev.filter(item => item.id !== review.id))
      notify('Review deleted')
    } else {
      notify(result.error.message)
    }
    setBusyId('')
  }

  const counts = {
    pending: reviews.filter(review => review.status === 'pending').length,
    approved: reviews.filter(review => review.status === 'approved').length,
    hidden: reviews.filter(review => review.status === 'hidden').length,
  }
  const shown = filter === 'all' ? reviews : reviews.filter(review => review.status === filter)

  return (
    <div className="glass-card rounded-xl p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Star className="w-4 h-4 text-amber-400" />
        <div className="font-semibold">Reviews moderation</div>
        <span className="ml-auto text-[10px] text-slate-500">Approve · hide · delete</span>
      </div>
      <p className="text-[11px] text-slate-400 mt-1 mb-4">Only approved reviews appear on the homepage and dashboard. Customers can see their own pending review.</p>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="w-4 h-4 animate-spin text-maroon-500" /> Loading the moderation queue…</div>
      )}

      {!loading && !session && (
        <div className="text-xs text-slate-400 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
          Sign in with the site owner account to moderate customer reviews.
        </div>
      )}

      {!loading && session && !isReviewModerator(session) && (
        <div className="space-y-3 text-xs text-slate-300">
          <div className="flex items-start gap-2 text-amber-300 font-semibold">
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> Owner-only moderation
          </div>
          <p className="text-slate-400">This account is not a moderator yet. Two one-time steps unlock the queue:</p>
          <ol className="list-decimal list-inside space-y-1 text-slate-400">
            <li>Run <code className="text-slate-200">supabase/reviews.sql</code> in the Supabase SQL editor.</li>
            <li>Grant your account the moderator role, then sign out and back in.</li>
          </ol>
          <pre className="overflow-x-auto rounded-lg bg-navy-950/70 border border-glassborder p-3 text-[10px] leading-relaxed text-slate-300">{ROLE_SQL}</pre>
        </div>
      )}

      {!loading && session && isReviewModerator(session) && failure && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/40 p-3 text-[11px] text-amber-200">
          <div className="font-semibold mb-1">Moderation queue unavailable</div>
          <div className="text-amber-200/80">{failure.message}</div>
          {failure.reason === 'missing_table' && (
            <div className="mt-2 text-amber-200/70">Run <code>supabase/reviews.sql</code> in the Supabase SQL editor, then reload.</div>
          )}
        </div>
      )}

      {!loading && session && isReviewModerator(session) && !failure && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {([
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'approved', label: `Approved (${counts.approved})` },
              { id: 'hidden', label: `Hidden (${counts.hidden})` },
              { id: 'all', label: `All (${reviews.length})` },
            ] as const).map(tab => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border ${filter === tab.id ? 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50' : 'bg-navy-800 border-glassborder text-slate-300'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">No reviews in this state.</div>
          ) : (
            <div className="space-y-2">
              {shown.map(review => (
                <div key={review.id} className="rounded-lg border border-glassborder bg-navy-900/50 p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold">{review.author_name}</span>
                    <Stars value={review.rating} />
                    <span className={`px-2 py-0.5 rounded-full border text-[9.5px] font-bold uppercase tracking-wide ${statusChip[review.status]}`}>{review.status}</span>
                    <span className="ml-auto text-[10px] text-slate-500">{shortDate(review.created_at)}</span>
                  </div>
                  <p className="text-[12.5px] text-slate-300 mt-2 whitespace-pre-line leading-relaxed">{review.comment}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2.5">
                    {review.status !== 'approved' && (
                      <button onClick={() => { void moderate(review, 'approved') }} disabled={busyId === review.id} className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-[10px] font-bold hover:bg-emerald-500/25 disabled:opacity-50 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Approve
                      </button>
                    )}
                    {review.status !== 'hidden' && (
                      <button onClick={() => { void moderate(review, 'hidden') }} disabled={busyId === review.id} className="px-3 py-1.5 rounded-lg bg-slate-500/15 border border-slate-500/40 text-slate-200 text-[10px] font-bold hover:bg-slate-500/25 disabled:opacity-50 flex items-center gap-1">
                        <EyeOff className="w-3 h-3" /> Hide
                      </button>
                    )}
                    <button onClick={() => { void remove(review) }} disabled={busyId === review.id} className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-[10px] font-bold hover:bg-red-500/25 disabled:opacity-50 flex items-center gap-1">
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                    {review.status === 'hidden' && <XCircle className="w-3.5 h-3.5 text-slate-500" />}
                    {busyId === review.id && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
