import {
  getValidSession,
  supabasePublishableKey,
  supabaseUrl,
  type SupabaseSession,
} from './authService'

/**
 * Customer reviews live in Supabase (`public.reviews`).
 *
 * Public reads only ever return approved reviews. A signed-in customer can
 * submit or edit their own review, which always re-enters moderation. Only the
 * site owner (app_metadata.role = 'admin') can list everything and approve,
 * hide or delete a review. Those rules are enforced by row-level security in
 * `supabase/reviews.sql`; the UI mirrors them.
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

export type ReviewFailureReason = 'unconfigured' | 'missing_table' | 'unauthorized' | 'error'

export type ReviewFailure = { reason: ReviewFailureReason; message: string }

export type ReviewResult<T> = { ok: true; data: T } | { ok: false; error: ReviewFailure }

const TABLE = 'reviews'
const REVIEW_FIELDS = 'id,user_id,author_name,rating,comment,status,created_at,moderated_at'
const SETUP_HINT = 'Run supabase/reviews.sql in the Supabase SQL editor, then reload this page.'
const configured = Boolean(supabaseUrl && supabasePublishableKey)

function headers(token?: string) {
  return {
    apikey: supabasePublishableKey ?? '',
    Authorization: `Bearer ${token ?? supabasePublishableKey ?? ''}`,
    'Content-Type': 'application/json',
  }
}

function normalizeReview(raw: unknown): Review {
  const row = (raw ?? {}) as Record<string, unknown>
  const rating = Number(row.rating)
  const status = row.status
  return {
    id: String(row.id ?? ''),
    user_id: String(row.user_id ?? ''),
    author_name: typeof row.author_name === 'string' && row.author_name.trim() ? row.author_name : 'SafeDropship customer',
    rating: Number.isFinite(rating) ? Math.min(5, Math.max(1, Math.round(rating))) : 1,
    comment: typeof row.comment === 'string' ? row.comment : '',
    status: status === 'approved' || status === 'hidden' ? status : 'pending',
    created_at: typeof row.created_at === 'string' ? row.created_at : new Date().toISOString(),
    moderated_at: typeof row.moderated_at === 'string' ? row.moderated_at : null,
  }
}

async function failure(res: Response): Promise<ReviewFailure> {
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  const code = typeof body?.code === 'string' ? body.code : ''
  if (res.status === 404 || code === 'PGRST205' || code === '42P01') {
    return { reason: 'missing_table', message: `The reviews table does not exist yet. ${SETUP_HINT}` }
  }
  if (res.status === 401 || res.status === 403) {
    return {
      reason: 'unauthorized',
      message: typeof body?.message === 'string' ? body.message : 'Your account is not allowed to change reviews.',
    }
  }
  const message =
    (typeof body?.message === 'string' && body.message) ||
    (typeof body?.hint === 'string' && body.hint) ||
    (typeof body?.details === 'string' && body.details) ||
    `Supabase request failed (${res.status}).`
  return { reason: 'error', message }
}

function networkFailure(): ReviewFailure {
  return { reason: 'error', message: 'Could not reach Supabase. Check your connection and try again.' }
}

function notConfigured(): ReviewFailure {
  return { reason: 'unconfigured', message: 'Supabase is not configured, so reviews are unavailable.' }
}

/** Approved reviews only — this is what every visitor sees. */
export async function fetchApprovedReviews(): Promise<ReviewResult<Review[]>> {
  if (!configured) return { ok: false, error: notConfigured() }
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/${TABLE}?select=${REVIEW_FIELDS}&status=eq.approved&order=created_at.desc&limit=200`,
      { headers: headers() },
    )
    if (!res.ok) return { ok: false, error: await failure(res) }
    const rows = await res.json()
    return { ok: true, data: Array.isArray(rows) ? rows.map(normalizeReview) : [] }
  } catch {
    return { ok: false, error: networkFailure() }
  }
}

export async function fetchMyReview(session: SupabaseSession): Promise<ReviewResult<Review | null>> {
  if (!configured) return { ok: false, error: notConfigured() }
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/${TABLE}?select=${REVIEW_FIELDS}&user_id=eq.${session.user.id}&limit=1`,
      { headers: headers(session.access_token) },
    )
    if (!res.ok) return { ok: false, error: await failure(res) }
    const rows = await res.json()
    const first = Array.isArray(rows) ? rows[0] : null
    return { ok: true, data: first ? normalizeReview(first) : null }
  } catch {
    return { ok: false, error: networkFailure() }
  }
}

/** Creates or updates the signed-in customer's single review, always back in moderation. */
export async function submitReview({
  session,
  rating,
  comment,
}: {
  session: SupabaseSession
  rating: number
  comment: string
}): Promise<ReviewResult<Review>> {
  if (!configured) return { ok: false, error: notConfigured() }
  const authorName =
    session.user.user_metadata?.name?.trim() ||
    session.user.email?.split('@')[0] ||
    'SafeDropship customer'
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${TABLE}?on_conflict=user_id&select=${REVIEW_FIELDS}`, {
      method: 'POST',
      headers: { ...headers(session.access_token), Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({
        user_id: session.user.id,
        author_name: authorName,
        rating: Math.min(5, Math.max(1, Math.round(rating))),
        comment: comment.trim(),
        status: 'pending',
      }),
    })
    if (!res.ok) return { ok: false, error: await failure(res) }
    const rows = await res.json()
    const first = Array.isArray(rows) ? rows[0] : null
    if (!first) return { ok: false, error: { reason: 'error', message: 'Supabase did not return the saved review.' } }
    return { ok: true, data: normalizeReview(first) }
  } catch {
    return { ok: false, error: networkFailure() }
  }
}

export function isReviewModerator(session: SupabaseSession | null): boolean {
  return session?.user.app_metadata?.role === 'admin'
}

/** Owner-only: every review in every status, newest first. */
export async function fetchModerationQueue(session: SupabaseSession): Promise<ReviewResult<Review[]>> {
  if (!configured) return { ok: false, error: notConfigured() }
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${TABLE}?select=${REVIEW_FIELDS}&order=created_at.desc&limit=500`, {
      headers: headers(session.access_token),
    })
    if (!res.ok) return { ok: false, error: await failure(res) }
    const rows = await res.json()
    return { ok: true, data: Array.isArray(rows) ? rows.map(normalizeReview) : [] }
  } catch {
    return { ok: false, error: networkFailure() }
  }
}

export async function setReviewStatus(
  session: SupabaseSession,
  reviewId: string,
  status: ReviewStatus,
): Promise<ReviewResult<Review>> {
  if (!configured) return { ok: false, error: notConfigured() }
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${TABLE}?id=eq.${reviewId}&select=${REVIEW_FIELDS}`, {
      method: 'PATCH',
      headers: { ...headers(session.access_token), Prefer: 'return=representation' },
      body: JSON.stringify({
        status,
        moderated_at: new Date().toISOString(),
        moderated_by: session.user.id,
      }),
    })
    if (!res.ok) return { ok: false, error: await failure(res) }
    const rows = await res.json()
    const first = Array.isArray(rows) ? rows[0] : null
    if (!first) return { ok: false, error: { reason: 'error', message: 'Supabase did not return the updated review.' } }
    return { ok: true, data: normalizeReview(first) }
  } catch {
    return { ok: false, error: networkFailure() }
  }
}

export async function deleteReview(
  session: SupabaseSession,
  reviewId: string,
): Promise<ReviewResult<true>> {
  if (!configured) return { ok: false, error: notConfigured() }
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${TABLE}?id=eq.${reviewId}`, {
      method: 'DELETE',
      headers: { ...headers(session.access_token), Prefer: 'return=minimal' },
    })
    if (!res.ok) return { ok: false, error: await failure(res) }
    return { ok: true, data: true }
  } catch {
    return { ok: false, error: networkFailure() }
  }
}

export function averageRating(reviews: Review[]): number | null {
  if (reviews.length === 0) return null
  const total = reviews.reduce((sum, review) => sum + review.rating, 0)
  return Math.round((total / reviews.length) * 10) / 10
}

export async function currentReviewer(): Promise<SupabaseSession | null> {
  return getValidSession()
}
