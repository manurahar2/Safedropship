import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, Send, ShieldCheck, Star } from 'lucide-react'
import {
  averageRating,
  currentReviewer,
  fetchApprovedReviews,
  fetchMyReview,
  submitReview,
  type Review,
} from '../data/reviewsService'
import type { AuthSession } from '../data/authService'

function Stars({ value, size = 'w-4 h-4' }: { value: number; size?: string }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(star => (
        <Star key={star} className={`${size} ${star <= Math.round(value) ? 'text-amber-400 fill-amber-400' : 'text-slate-600'}`} />
      ))}
    </div>
  )
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })

export default function ReviewsSection({
  onSignIn,
  embedded = false,
}: {
  onSignIn?: () => void
  embedded?: boolean
}) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'setup' | 'error'>('loading')
  const [reviews, setReviews] = useState<Review[]>([])
  const [session, setSession] = useState<AuthSession | null>(null)
  const [myReview, setMyReview] = useState<Review | null>(null)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const sectionRef = useRef<HTMLElement | null>(null)
  /* Nothing reads Firestore until the reviews block is actually scrolled near:
     the SDK is a 176 kB chunk and the login page must not fetch it for a block
     the visitor may never reach. */
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const element = sectionRef.current
    if (!element || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setInView(true)
        observer.disconnect()
      }
    }, { rootMargin: '300px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!inView) return
    let cancelled = false

    const load = async () => {
      const [approved, activeSession] = await Promise.all([fetchApprovedReviews(), currentReviewer()])
      if (cancelled) return
      setSession(activeSession)

      if (approved.ok) {
        setReviews(approved.data)
        setPhase('ready')
      } else if (approved.error.reason === 'permission' || approved.error.reason === 'unconfigured') {
        setPhase('setup')
      } else {
        setPhase('error')
        setError(approved.error.message)
      }

      if (activeSession) {
        const mine = await fetchMyReview(activeSession)
        if (!cancelled && mine.ok && mine.data) {
          setMyReview(mine.data)
          setRating(mine.data.rating)
          setComment(mine.data.comment)
        }
      }
    }

    void load()
    return () => { cancelled = true }
  }, [reloadKey, inView])

  const average = averageRating(reviews)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!session) return
    if (comment.trim().length < 10) {
      setError('Write at least 10 characters so your review is useful to other sellers.')
      return
    }
    setSubmitting(true)
    setError('')
    setNotice('')
    const result = await submitReview({ session, rating, comment })
    if (result.ok) {
      setMyReview(result.data)
      setNotice('Thanks — your review is saved. It appears publicly once the site owner approves it.')
    } else {
      setError(result.error.message)
    }
    setSubmitting(false)
  }

  return (
    <section ref={sectionRef} id="reviews" className={embedded ? 'space-y-4 scroll-mt-20' : 'py-16 max-w-[1400px] mx-auto px-4 lg:px-6 scroll-mt-20'}>
      <div className={embedded ? '' : 'text-center mb-8'}>
        <h2 className={embedded ? 'text-2xl font-bold' : 'text-3xl lg:text-4xl font-extrabold'}>Customer Ratings &amp; Reviews</h2>
        <p className="text-slate-400 mt-2 text-sm">Real feedback from SafeDropship sellers and suppliers. Every review is moderated before it appears.</p>
      </div>

      {phase === 'loading' && (
        <div className="glass-card rounded-xl p-6 flex items-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-maroon-500" /> Loading approved reviews…
        </div>
      )}

      {phase === 'setup' && (
        <div className="glass-card rounded-xl p-6 text-center">
          <Star className="w-6 h-6 text-amber-400 mx-auto mb-2" />
          <div className="font-semibold">Reviews open soon</div>
          <p className="text-xs text-slate-400 mt-1">The customer review store is being connected — check back shortly to read and post reviews.</p>
        </div>
      )}

      {phase === 'error' && (
        <div className="glass-card rounded-xl p-6 text-sm">
          <div className="flex items-center gap-2 text-amber-400 font-semibold"><AlertTriangle className="w-4 h-4" /> Reviews could not load</div>
          <p className="text-xs text-slate-400 mt-1">{error}</p>
          <button onClick={() => { setPhase('loading'); setError(''); setReloadKey(key => key + 1) }} className="mt-3 px-3 py-2 rounded-lg border border-glassborder text-xs font-semibold hover:bg-white/5">Try again</button>
        </div>
      )}

      {phase === 'ready' && (
        <div className="grid lg:grid-cols-3 gap-4 items-start">
          <div className="space-y-4">
            <div className="glass-card rounded-xl p-5 text-center">
              <div className="text-5xl font-extrabold">{average === null ? '—' : average.toFixed(1)}<span className="text-lg text-slate-400 font-semibold">/5</span></div>
              <div className="mt-2 flex justify-center"><Stars value={average ?? 0} size="w-4.5 h-4.5" /></div>
              <div className="text-xs text-slate-300 mt-2 font-semibold">
                {reviews.length} approved review{reviews.length === 1 ? '' : 's'}
              </div>
              <div className="text-[10px] text-slate-500 mt-1">Live average of all approved reviews</div>
            </div>

            {session ? (
              <form onSubmit={submit} className="glass-card rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 font-semibold"><Star className="w-4 h-4 text-amber-400" /> {myReview ? 'Edit your review' : 'Write a review'}</div>
                <div>
                  <div className="text-[10px] uppercase tracking-wide text-slate-500 mb-1.5">Your rating</div>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map(star => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={`${star} star${star === 1 ? '' : 's'}`}
                        aria-pressed={rating === star}
                        className="p-0.5"
                      >
                        <Star className={`w-6 h-6 transition ${star <= rating ? 'text-amber-400 fill-amber-400' : 'text-slate-600 hover:text-amber-300'}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block text-[10px] uppercase tracking-wide text-slate-500">
                  Your review
                  <textarea
                    value={comment}
                    onChange={event => setComment(event.target.value)}
                    rows={4}
                    maxLength={2000}
                    placeholder="What changed for your store after switching to SafeDropship?"
                    className="mt-1 w-full px-3 py-2.5 rounded-lg bg-navy-900/70 border border-glassborder text-sm outline-none placeholder-slate-600 resize-y"
                  />
                </label>
                {myReview && (
                  <div className={`text-[10px] font-semibold ${myReview.status === 'approved' ? 'text-emerald-400' : 'text-amber-400'}`}>
                    Current status: {myReview.status === 'approved' ? 'approved and live' : myReview.status === 'hidden' ? 'hidden by the owner — edit and resubmit' : 'awaiting owner approval'}
                  </div>
                )}
                {notice && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {notice}
                  </div>
                )}
                {error && (
                  <div className="px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300">{error}</div>
                )}
                <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {submitting ? 'Saving to Firestore…' : myReview ? 'Resubmit for approval' : 'Submit review'}
                </button>
                <div className="text-[10px] text-slate-500 flex items-start gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 mt-0.5 shrink-0" /> Posted from your verified account. Only approved reviews are public.
                </div>
              </form>
            ) : (
              <div className="glass-card rounded-xl p-5 text-sm">
                <div className="flex items-center gap-2 font-semibold"><Star className="w-4 h-4 text-amber-400" /> Sign in to rate SafeDropship</div>
                <p className="text-xs text-slate-400 mt-1">Reviews come from verified accounts so every rating is real.</p>
                {onSignIn ? (
                  <button onClick={onSignIn} className="mt-3 w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold">Sign in to write a review</button>
                ) : (
                  <p className="text-[11px] text-slate-500 mt-3">Sign in to your SafeDropship account to post a review.</p>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 glass-card rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="font-semibold">Approved reviews</div>
              <span className="text-[10px] text-slate-500">Newest first · average updates live</span>
            </div>
            {reviews.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No approved reviews yet — your review could be the first one shown here.
              </div>
            ) : (
              <div className="space-y-3">
                {reviews.map(review => (
                  <div key={review.id} className="rounded-lg border border-glassborder bg-navy-900/40 p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-maroon-600 to-slateblue-600 flex items-center justify-center text-[10px] font-bold">
                        {review.author_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="text-xs font-semibold">{review.author_name}</div>
                      <Stars value={review.rating} size="w-3.5 h-3.5" />
                      <span className="ml-auto text-[10px] text-slate-500">{shortDate(review.created_at)}</span>
                    </div>
                    <p className="text-[13px] text-slate-300 mt-2 whitespace-pre-line leading-relaxed">{review.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
