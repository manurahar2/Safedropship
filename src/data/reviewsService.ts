import { getValidSession, type AuthSession } from './authService'
import { reviewsRef } from './firebase'
import { getFirestoreClient } from './firestore'

/**
 * Customer reviews live in the Firestore `reviews` collection, one document per
 * customer (the document id is their uid).
 *
 * Public reads only ever return approved reviews. A signed-in customer can
 * submit or edit their own review, which always re-enters moderation. Only the
 * site owner (profile role `admin`) can list everything and approve, hide or
 * delete a review. Those rules are enforced by `firestore.rules`; the UI mirrors
 * them.
 */

export type ReviewStatus = 'pending' | 'approved' | 'hidden'

export type Review = {
  id: string
  user_id: string
  author_name: string
  rating: number
  comment: string
  status: ReviewStatus
  created_at: string
  moderated_at: string | null
}

export type ReviewFailureReason = 'unconfigured' | 'permission' | 'unauthorized' | 'error'

export type ReviewFailure = { reason: ReviewFailureReason; message: string }

export type ReviewResult<T> = { ok: true; data: T } | { ok: false; error: ReviewFailure }

const COLLECTION = 'reviews'
const RULES_HINT = 'Deploy firestore.rules so customers can read and save reviews.'

function normalizeReview(reviewId: string, raw: unknown): Review {
  const row = (raw ?? {}) as Record<string, unknown>
  const rating = Number(row.rating)
  const status = row.status
  return {
    id: typeof row.id === 'string' && row.id ? row.id : reviewId,
    user_id: String(row.user_id ?? ''),
    author_name: typeof row.author_name === 'string' && row.author_name.trim() ? row.author_name : 'SafeDropship customer',
    rating: Number.isFinite(rating) ? Math.min(5, Math.max(1, Math.round(rating))) : 1,
    comment: typeof row.comment === 'string' ? row.comment : '',
    status: status === 'approved' || status === 'hidden' ? status : 'pending',
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    moderated_at: typeof row.moderated_at === 'string' ? row.moderated_at : null,
  }
}

function failure(error: unknown): ReviewFailure {
  const code = (error as { code?: string } | null)?.code ?? ''
  const message = error instanceof Error ? error.message : String(error)
  if (code.includes('permission-denied')) {
    return { reason: 'permission', message: `Firestore rejected the review request. ${RULES_HINT}` }
  }
  if (code.includes('unauthenticated')) {
    return { reason: 'unauthorized', message: 'Sign in to write a review.' }
  }
  if (code.includes('unavailable')) {
    return { reason: 'error', message: 'Could not reach Firestore. Check your connection and try again.' }
  }
  return { reason: 'error', message: message || 'The review request failed.' }
}

const newestFirst = (a: Review, b: Review) => (a.created_at < b.created_at ? 1 : -1)

/** Approved reviews only — this is what every visitor sees. */
export async function fetchApprovedReviews(): Promise<ReviewResult<Review[]>> {
  try {
    const { fs } = await getFirestoreClient()
    const snapshot = await fs.getDocs(fs.query(await reviewsRef(), fs.where('status', '==', 'approved'), fs.limit(200)))
    return { ok: true, data: snapshot.docs.map(entry => normalizeReview(entry.id, entry.data())).sort(newestFirst) }
  } catch (error) {
    return { ok: false, error: failure(error) }
  }
}

export async function fetchMyReview(session: AuthSession): Promise<ReviewResult<Review | null>> {
  try {
    const { fs, db } = await getFirestoreClient()
    const snapshot = await fs.getDoc(fs.doc(db, COLLECTION, session.user.id))
    return { ok: true, data: snapshot.exists() ? normalizeReview(snapshot.id, snapshot.data()) : null }
  } catch (error) {
    return { ok: false, error: failure(error) }
  }
}

/** Creates or updates the signed-in customer's single review, always back in moderation. */
export async function submitReview({
  session,
  rating,
  comment,
}: {
  session: AuthSession
  rating: number
  comment: string
}): Promise<ReviewResult<Review>> {
  const authorName =
    session.user.user_metadata?.name?.trim() ||
    session.user.email?.split('@')[0] ||
    'SafeDropship customer'
  try {
    const { fs, db } = await getFirestoreClient()
    const reference = fs.doc(db, COLLECTION, session.user.id)
    const existing = await fs.getDoc(reference)
    const payload = {
      user_id: session.user.id,
      author_name: authorName,
      rating: Math.min(5, Math.max(1, Math.round(rating))),
      comment: comment.trim(),
      status: 'pending' as ReviewStatus,
      created_at: existing.exists()
        ? (existing.data().created_at as string) ?? new Date().toISOString()
        : new Date().toISOString(),
      moderated_at: null,
    }
    await fs.setDoc(reference, payload, { merge: true })
    return { ok: true, data: normalizeReview(reference.id, payload) }
  } catch (error) {
    return { ok: false, error: failure(error) }
  }
}

export function isReviewModerator(session: AuthSession | null): boolean {
  return session?.user.app_metadata?.role === 'admin'
}

/** Owner-only: every review in every status, newest first. */
export async function fetchModerationQueue(session: AuthSession): Promise<ReviewResult<Review[]>> {
  void session
  try {
    const { fs } = await getFirestoreClient()
    const snapshot = await fs.getDocs(await reviewsRef())
    return { ok: true, data: snapshot.docs.map(entry => normalizeReview(entry.id, entry.data())).sort(newestFirst) }
  } catch (error) {
    return { ok: false, error: failure(error) }
  }
}

export async function setReviewStatus(
  session: AuthSession,
  reviewId: string,
  status: ReviewStatus,
): Promise<ReviewResult<Review>> {
  try {
    const { fs, db } = await getFirestoreClient()
    const reference = fs.doc(db, COLLECTION, reviewId)
    await fs.updateDoc(reference, {
      status,
      moderated_at: new Date().toISOString(),
      moderated_by: session.user.id,
    })
    const snapshot = await fs.getDoc(reference)
    return { ok: true, data: normalizeReview(reference.id, snapshot.data()) }
  } catch (error) {
    return { ok: false, error: failure(error) }
  }
}

export async function deleteReview(session: AuthSession, reviewId: string): Promise<ReviewResult<true>> {
  void session
  try {
    const { fs, db } = await getFirestoreClient()
    await fs.deleteDoc(fs.doc(db, COLLECTION, reviewId))
    return { ok: true, data: true }
  } catch (error) {
    return { ok: false, error: failure(error) }
  }
}

export function averageRating(reviews: Review[]): number | null {
  if (reviews.length === 0) return null
  const total = reviews.reduce((sum, review) => sum + review.rating, 0)
  return Math.round((total / reviews.length) * 10) / 10
}

export async function currentReviewer(): Promise<AuthSession | null> {
  return getValidSession()
}
