/**
 * The per-user search budget.
 *
 * Both search routes are signed-in only, so the reader allowance belongs to the
 * deployment rather than to an anonymous caller — but one account could still
 * spend all of it: a broad keyword reads a dozen supplier pages, and a seller who
 * types one keyword after another burns the allowance every other seller shares.
 * This module gives each account a fixed number of searches per window.
 *
 * A keyword the shared cache already holds is never charged, because it answers
 * from `_liveCache.ts` without touching a supplier page. Repeat searches — the
 * normal path once a keyword has been searched by anyone — keep working with no
 * wait at all; only a keyword nobody has read yet spends the budget.
 *
 * `SEARCH_RATE_LIMIT` sets the searches allowed per window. Firestore, when a
 * service account is configured, keeps the count across serverless instances
 * (best effort: two simultaneous requests may both read the same count); without
 * it, each warm instance enforces its own window.
 */

import { firestoreAdminConfigured, getDocument, setDocument } from './_firestore.js'
import { cacheKeyFor, prewarmed, readCached, TTL_SEARCH, TTL_TRENDING } from './_liveCache.js'

export type SearchQuota = {
  /** False when this search would go over the user's window. */
  allowed: boolean
  /** Searches allowed per window. */
  limit: number
  /** Searches used in this window, including this one when allowed. */
  used: number
  /** Seconds until the window resets; 0 while the caller is under the limit. */
  retryAfterSeconds: number
}

const WINDOW_MS = 10 * 60_000
/** The window the budget is counted over, for the health route. */
export const QUOTA_WINDOW_MINUTES = WINDOW_MS / 60_000
const DEFAULT_LIMIT = 12
/** Clearing the map keeps a long-lived instance from holding every uid forever. */
const MEMORY_LIMIT = 2_000

export function searchQuotaLimit(): number {
  const configured = Number(process.env.SEARCH_RATE_LIMIT?.trim())
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : DEFAULT_LIMIT
}

const counters = new Map<string, { windowStart: number; used: number }>()

const windowStartFor = (now: number) => Math.floor(now / WINDOW_MS) * WINDOW_MS

function remember(uid: string, windowStart: number, used: number) {
  if (counters.size >= MEMORY_LIMIT && !counters.has(uid)) {
    const now = Date.now()
    for (const [key, entry] of counters) {
      if (entry.windowStart + WINDOW_MS <= now) counters.delete(key)
    }
    if (counters.size >= MEMORY_LIMIT) counters.delete(counters.keys().next().value as string)
  }
  counters.set(uid, { windowStart, used })
}

/**
 * Counts one search for the account and reports whether it may run. Call it only
 * when the keyword is not cached — `isCachedKeyword` answers that question — so a
 * cached search never spends the budget.
 */
export async function takeSearch(uid: string): Promise<SearchQuota> {
  const limit = searchQuotaLimit()
  const now = Date.now()
  const windowStart = windowStartFor(now)

  const local = counters.get(uid)
  let used = local && local.windowStart === windowStart ? local.used : 0

  if (firestoreAdminConfigured()) {
    const document = await getDocument(`search_quota/${uid}`)
    if (Number(document?.windowStart) === windowStart) {
      used = Math.max(used, Number(document?.used) || 0)
    }
  }

  const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + WINDOW_MS - now) / 1000))

  if (used >= limit) {
    remember(uid, windowStart, used)
    return { allowed: false, limit, used, retryAfterSeconds }
  }

  const next = used + 1
  remember(uid, windowStart, next)
  if (firestoreAdminConfigured()) {
    try {
      await setDocument(`search_quota/${uid}`, { windowStart, used: next })
    } catch {
      /* The count is enforcement, not data: a failed write must not fail the search. */
    }
  }
  return { allowed: true, limit, used: next, retryAfterSeconds: 0 }
}

/**
 * True when the search job for these options would answer from the shared cache,
 * i.e. spend no supplier read. The key is the same one `runLiveSearch` builds, so
 * the exemption never covers a keyword that would actually be read.
 */
export async function isCachedKeyword(options: {
  q: string
  supplier?: string
  trending?: boolean
}): Promise<boolean> {
  const trending = options.trending ?? !options.q.trim()
  const cached = await readCached(
    cacheKeyFor(options),
    trending ? TTL_TRENDING : TTL_SEARCH,
  )
  if (cached) return true
  /* A prewarmed keyword is answered from the bundled snapshot too: it reads no
     supplier page, so it must not spend the budget either. */
  return prewarmed(options) !== null
}

/** A message a seller can act on, rather than a bare 429. */
export function quotaMessage(quota: SearchQuota): string {
  const minutes = Math.max(1, Math.ceil(quota.retryAfterSeconds / 60))
  return `Search limit reached: ${quota.limit} new keywords per 10 minutes keeps the supplier allowance shared by everyone. Keywords already searched still load instantly — new ones work again in about ${minutes} minute${minutes === 1 ? '' : 's'}.`
}