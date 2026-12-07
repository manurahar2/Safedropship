/**
 * Shared cache for live searches.
 *
 * Every keyword used to be read from the suppliers again for every caller, so
 * the same search spent the reader's per-minute quota twice and could come back
 * with a different number of products each time. A repeat search now lands here
 * first: the parsed rows are kept for a short while, so another user, another
 * device or a refresh is answered without touching a supplier page.
 *
 * Firestore is optional. Without a service account the cache lives in this
 * serverless instance's memory, which still folds the searches of one warm
 * instance together.
 */

import { firestoreAdminConfigured, getDocument, setDocument } from './_firestore.js'
import type { LiveRow, LiveSupplierName } from './_liveParse.js'

export const TTL_SEARCH = 20 * 60_000
export const TTL_TRENDING = 60 * 60_000

export type CachedStatus = {
  supplier: LiveSupplierName
  count: number
  ok: boolean
  message: string
}

export type CachedSearch = {
  items: LiveRow[]
  statuses: CachedStatus[]
  pagesRead: number
  /** When these rows were read from the suppliers. */
  savedAt: number
}

const COLLECTION = 'live_search_cache'
/** Bumped when the parsers change, so a stale snapshot is never served. */
const CACHE_VERSION = 4
/** A Firestore document stays well under 1 MB at this many rows. */
const MAX_ITEMS = 300
const MEMORY_LIMIT = 50

const memory = new Map<string, CachedSearch>()

/**
 * Counters for the owner health route: how often a search was answered without
 * reading a supplier page. They describe this serverless instance only — a cold
 * instance starts at zero, which is itself the useful signal when no Firestore
 * service account is configured.
 */
const startedAt = Date.now()
const stats = { lookups: 0, hits: 0, writes: 0 }

export type CacheStats = {
  lookups: number
  hits: number
  /** Answered from cache ÷ looked up, 0…1. Zero until a search runs here. */
  hitRate: number
  writes: number
  /** Keywords this instance holds in memory right now. */
  entries: number
  /** When this instance started counting. */
  since: number
}

export function cacheStats(): CacheStats {
  return {
    lookups: stats.lookups,
    hits: stats.hits,
    hitRate: stats.lookups === 0 ? 0 : Math.round((stats.hits / stats.lookups) * 1000) / 1000,
    writes: stats.writes,
    entries: memory.size,
    since: startedAt,
  }
}

/** One entry per supplier filter and keyword, e.g. `all:phone case`. */
export function cacheKeyFor(input: { q: string; supplier?: string; trending?: boolean }): string {
  const supplier = input.supplier ?? 'all'
  const trending = input.trending ?? !input.q.trim()
  return `v${CACHE_VERSION}:${supplier}:${trending ? 'trending' : input.q.trim().toLowerCase()}`
}

const documentId = (key: string) =>
  key.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 120) || 'empty'

function remember(key: string, value: CachedSearch) {
  if (memory.size >= MEMORY_LIMIT) memory.delete(memory.keys().next().value as string)
  memory.set(key, value)
}

export async function readCached(key: string, ttl: number): Promise<CachedSearch | null> {
  stats.lookups += 1
  const local = memory.get(key)
  if (local && Date.now() - local.savedAt < ttl) {
    stats.hits += 1
    return local
  }
  if (!firestoreAdminConfigured()) return null

  const document = await getDocument(`${COLLECTION}/${documentId(key)}`)
  if (typeof document?.payload !== 'string') return null
  try {
    const parsed = JSON.parse(document.payload) as CachedSearch
    if (!Array.isArray(parsed.items) || Date.now() - Number(parsed.savedAt) >= ttl) return null
    remember(key, parsed)
    stats.hits += 1
    return parsed
  } catch {
    return null
  }
}

export async function writeCached(key: string, value: CachedSearch): Promise<void> {
  const trimmed: CachedSearch = { ...value, items: value.items.slice(0, MAX_ITEMS) }
  remember(key, trimmed)
  stats.writes += 1
  if (!firestoreAdminConfigured()) return
  try {
    await setDocument(`${COLLECTION}/${documentId(key)}`, {
      payload: JSON.stringify(trimmed),
      savedAt: trimmed.savedAt,
    })
  } catch {
    /* A cache write never fails the search it is caching. */
  }
}
