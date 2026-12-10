/**
 * GET /api/health — owner only.
 *
 * The question this answers is “why is the search coming back empty?” without
 * opening a terminal: it lists which deployment credentials exist (never their
 * values), how well the live-search cache is answering on the instance that took
 * the call, and what the per-user budget is. The `hints` array turns those flags
 * into the sentence a seller would otherwise have to be debugged for.
 *
 * Owner-only on purpose: this is a deployment diagnostic (`requireAdmin`, the
 * verified `ADMIN_EMAIL` account), not a public status page.
 */

import { send, type ApiRequest, type ApiResponse } from './_http.js'
import { requireAdmin } from './_auth.js'
import { firestoreAdminConfigured, getDocument } from './_firestore.js'
import { lwaClientId, lwaClientSecret, refreshTokenEnv } from './_amazon.js'
import { aliExpressConfigured, cjConfigured } from './_suppliers.js'
import { cacheStats, TTL_SEARCH, TTL_TRENDING } from './_liveCache.js'
import { readerKeyConfigured } from './_liveSearch.js'
import { QUOTA_WINDOW_MINUTES, searchQuotaLimit } from './_rateLimit.js'

type Check = {
  id: 'amazon' | 'aliexpress' | 'cj' | 'firestore' | 'jina'
  label: string
  configured: boolean
  /** Environment variable names only — a value is never echoed. */
  env: string[]
  /** What stops working while this is unset. */
  affects: string
  /** Something the route verified itself, when it could. */
  note?: string
}

const minutes = (ms: number) => Math.round(ms / 60_000)

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  const owner = await requireAdmin(req, res)
  if (!owner) return

  const amazon = Boolean(lwaClientId() && lwaClientSecret() && refreshTokenEnv())
  const aliexpress = aliExpressConfigured()
  const cj = cjConfigured()
  const firestore = firestoreAdminConfigured()
  const jina = readerKeyConfigured()

  /* The flags above only prove a variable exists. When Firestore is configured,
     one real read shows whether the service account actually works — that is the
     difference between "set" and "usable". */
  const profile = firestore ? await getDocument(`users/${owner.uid}`) : null

  const checks: Check[] = [
    {
      id: 'amazon',
      label: 'Amazon SP-API',
      configured: amazon,
      env: ['AMAZON_SPAPI_CLIENT_ID', 'AMAZON_SPAPI_CLIENT_SECRET', 'AMAZON_SPAPI_REFRESH_TOKEN', 'AMAZON_SPAPI_SELLER_ID'],
      affects: 'Connecting Amazon and pushing listings — /api/amazon/connect answers 503 until the token exists, and push needs the seller ID.',
    },
    {
      id: 'aliexpress',
      label: 'AliExpress affiliate API',
      configured: aliexpress,
      env: ['ALIEXPRESS_APP_KEY', 'ALIEXPRESS_APP_SECRET'],
      affects: 'The AliExpress adapter answers “catalogue” instead of live rows; results still arrive from page reads.',
    },
    {
      id: 'cj',
      label: 'CJ Dropshipping API',
      configured: cj,
      env: ['CJ_API_KEY', 'CJ_EMAIL'],
      affects: 'The CJ adapter answers “catalogue” instead of live rows; results still arrive from page reads.',
    },
    {
      id: 'firestore',
      label: 'Firestore service account',
      configured: firestore,
      env: ['FIREBASE_SERVICE_ACCOUNT_JSON'],
      affects: 'Accounts, admin routes, the durable live-search cache and the cross-instance per-user budget.',
      ...(firestore
        ? {
            note: profile
              ? 'A test read of your own user document succeeded.'
              : 'Configured, but the test read returned no document — check the private key and Firestore rules for server writes.',
          }
        : {}),
    },
    {
      id: 'jina',
      label: 'Jina reader key',
      configured: jina,
      env: ['JINA_API_KEY'],
      affects: 'Supplier page reads: without it the free public reader answers, which drops pages under load.',
    },
  ]

  const cache = cacheStats()
  const hints: string[] = []

  if (!jina) {
    hints.push(
      'No JINA_API_KEY: supplier pages are read through the free public reader, which drops pages when several searches run at once — a keyword can come back with 0 rows and no error, and the same keyword usually answers on a retry.',
    )
  }
  if (!aliexpress && !cj) {
    hints.push(
      'No supplier API keys: every result comes from page reads (the /api/search-products fallback), so a slow or empty keyword is the reader, not the deployment.',
    )
  }
  if (!firestore) {
    hints.push(
      'No Firestore service account: the live-search cache (and the per-user search budget) exists only inside each serverless instance, so a keyword may be read twice and a limit can be bypassed by landing on another instance.',
    )
  }
  if (!amazon) {
    hints.push('Amazon credentials are missing: /api/amazon/connect returns 503, so Amazon cannot be connected. Set AMAZON_SPAPI_CLIENT_ID, AMAZON_SPAPI_CLIENT_SECRET and AMAZON_SPAPI_REFRESH_TOKEN, then redeploy.')
  }
  if (cache.lookups >= 5 && cache.hitRate < 0.2) {
    hints.push(
      `Cache hit-rate is ${Math.round(cache.hitRate * 100)}% over ${cache.lookups} lookups on this instance: keywords are being read from the suppliers nearly every time, so the reader allowance drains fastest.`,
    )
  }

  send(res, 200, {
    ok: true,
    owner: owner.email,
    checkedAt: new Date().toISOString(),
    checks,
    ready: {
      search: aliexpress || cj || jina,
      amazon,
      durableSearchCache: firestore,
    },
    search: {
      reader: jina ? 'deployment key (higher read allowance)' : 'free public reader (about 20 reads a minute)',
      cache: {
        scope: firestore ? 'Firestore + this instance' : 'this instance only',
        lookups: cache.lookups,
        hits: cache.hits,
        hitRate: cache.hitRate,
        hitRatePercent: Math.round(cache.hitRate * 100),
        writes: cache.writes,
        entries: cache.entries,
        prewarmedKeywords: cache.prewarmKeywords,
        prewarmHits: cache.prewarmHits,
        since: new Date(cache.since).toISOString(),
        ttlMinutes: { keyword: minutes(TTL_SEARCH), trending: minutes(TTL_TRENDING) },
      },
      quota: {
        newKeywordsPerWindow: searchQuotaLimit(),
        windowMinutes: QUOTA_WINDOW_MINUTES,
        enforcedAcross: firestore ? 'Firestore, every instance' : 'this instance only (set FIREBASE_SERVICE_ACCOUNT_JSON for all instances)',
      },
    },
    hints,
  })
}