/**
 * Amazon API — one serverless function for every /api/amazon/* route.
 *
 * Vercel's Hobby plan allows 12 functions per deployment, so all four routes
 * share this file and `vercel.json` maps /api/amazon/<route> onto
 * /api/amazon?route=<route>. The callback URL stays identical, so the redirect
 * URI registered with Amazon Seller Central keeps working.
 *
 *  connect    — POST { origin, marketplace } → Amazon's consent URL
 *  callback   — GET ?spapi_oauth_code&selling_partner_id&state → stores the token
 *  push       — POST { marketplace, items } → submits a JSON_LISTINGS_FEED
 *  feed       — GET ?marketplace&feedId → that feed's processing report
 */

import { readBody, routeParam, send, type ApiRequest, type ApiResponse } from './_http.js'
import { requireUser } from './_auth.js'
import { signState, verifyState } from './_state.js'
import { firestoreAdminConfigured, getDocument, writeUserDocument } from './_firestore.js'
import {
  appId, feedStatus, lwaAccessToken, lwaClientId, lwaClientSecret, MARKETPLACES, marketplaceOf,
  submitListingsFeed, type AmazonPushInput,
} from './_amazon.js'

/**
 * POST /api/amazon/connect
 *
 * POST { origin, marketplace } → { ok: true, url }
 *
 * The caller is verified server-side, so the uid inside the signed OAuth `state`
 * is the authenticated account — never a value the browser chooses. The Amazon
 * app id lives only in this deployment's environment, so the customer never
 * types an API key, a client secret or a password.
 */
async function connect(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ origin?: string; marketplace?: string }>(req) ?? {}
  const origin = String(body.origin ?? '').trim()
  const marketplace = marketplaceOf(body.marketplace)
  if (!/^https?:\/\/[^/]+$/.test(origin)) {
    send(res, 400, { ok: false, error: 'A valid app origin is required.' })
    return
  }

  const applicationId = appId()
  if (!applicationId) {
    send(res, 503, {
      ok: false,
      error: 'Amazon connection is not switched on for this deployment yet.',
      code: 'not_configured',
    })
    return
  }

  const consent = new URL('https://sellercentral.amazon.com/apps/authorize/consent')
  consent.searchParams.set('application_id', applicationId)
  consent.searchParams.set('state', signState({ uid: user.uid, origin, marketplace }))
  consent.searchParams.set('version', 'beta')

  send(res, 200, { ok: true, url: consent.toString() })
}

const queryString = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.trim() : ''

function redirect(res: ApiResponse, location: string) {
  res.status(302)
  res.setHeader('Location', location)
  res.setHeader('Cache-Control', 'no-store')
  res.end()
}

function callbackUrl(req: ApiRequest) {
  const configured = process.env.AMAZON_SPAPI_REDIRECT_URI?.trim() || process.env.AMAZON_REDIRECT_URI?.trim()
  if (configured) return configured
  const host = queryString(req.headers['x-forwarded-host']) || queryString(req.headers.host)
  const proto = queryString(req.headers['x-forwarded-proto']) || 'https'
  return host ? `${proto}://${host}/api/amazon/callback` : ''
}

/**
 * A self-contained answer for a callback whose origin cannot be verified.
 *
 * It used to be plain text, and an unexpected throw answered the seller with a
 * blank 500 page. This always renders something readable with a way back.
 */
function htmlPage(res: ApiResponse, heading: string, detail: string) {
  const escape = (value: string) => value.replace(/[&<>"']/g, char => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char
  ))
  res.status(400)
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Amazon connection · SafeDropship</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#F5F6F8;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#0f172a">
<main style="max-width:34rem;margin:1rem;padding:1.25rem;background:#fff;border:1px solid #e2e8f0;border-radius:1rem;box-shadow:0 1px 2px rgba(15,23,42,.06)">
<div style="display:flex;align-items:center;gap:.5rem;margin-bottom:.75rem">
<span style="display:inline-flex;align-items:center;justify-content:center;width:1.75rem;height:1.75rem;border-radius:.5rem;background:#B91C1C;color:#fff;font-weight:900;font-size:.8rem">S</span>
<strong style="font-size:.95rem">SafeDropship</strong></div>
<h1 style="font-size:1.05rem;margin:0 0 .35rem">${escape(heading)}</h1>
<p style="font-size:.8rem;line-height:1.5;color:#475569;margin:0 0 1rem">${escape(detail)}</p>
<a href="/dashboard?v=stores" style="display:inline-block;padding:.6rem 1rem;border-radius:.6rem;background:#B91C1C;color:#fff;font-size:.8rem;font-weight:700;text-decoration:none">Back to SafeDropship</a>
</main></body></html>`)
}

/**
 * GET /api/amazon/callback?spapi_oauth_code=...&selling_partner_id=...&state=...
 *
 * Amazon redirects here after the seller approves the app. The authorization code
 * is exchanged server-side with this deployment's LWA client id + secret, and the
 * resulting refresh token is written straight to `users/{uid}/connections/amazon`
 * through the Firestore REST API. The customer never sees a token, a key or a form.
 *
 * Whatever happens, the seller lands on /amazon-connected with an answer they can
 * read — never on a blank page.
 */
async function callback(req: ApiRequest, res: ApiResponse) {
  let origin = ''
  let marketplace = 'us'
  let sellingPartnerId = ''

  try {
    const state = verifyState(req.query?.state)
    if (!state) {
      htmlPage(
        res,
        'This Amazon link has expired',
        'The connection request was started more than 15 minutes ago, or it was not started from SafeDropship. Nothing was changed — open your dashboard and press Connect Amazon again.',
      )
      return
    }

    origin = state.origin
    marketplace = marketplaceOf(state.marketplace)
    sellingPartnerId = queryString(req.query?.selling_partner_id)

    /** The one place a result is reported: the page that explains it. */
    const finish = (status: string, reason = '') => {
      const query = `amazon=${status}&marketplace=${marketplace}&selling_partner_id=${encodeURIComponent(sellingPartnerId)}${reason ? `&reason=${encodeURIComponent(reason)}` : ''}`
      redirect(res, `${origin}/amazon-connected?${query}`)
    }

    const failure = queryString(req.query?.error_description) || queryString(req.query?.error)
    if (failure) {
      const detail = safeText(req.query?.error_description) || safeText(req.query?.error)
      console.warn(`[amazon-callback] Amazon returned an error: ${detail || 'no detail'}`)
      finish('declined', detail)
      return
    }

    const code = queryString(req.query?.spapi_oauth_code) || queryString(req.query?.code)
    if (!code) {
      finish('incomplete')
      return
    }

    const clientId = lwaClientId()
    const clientSecret = lwaClientSecret()
    if (!clientId || !clientSecret) {
      finish('unavailable')
      return
    }
    if (!firestoreAdminConfigured()) {
      finish('storage-unavailable')
      return
    }

    const response = await fetch('https://api.amazon.com/auth/o2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl(req),
      }),
    })
    const payload = (await response.json().catch(() => null)) as
      | { refresh_token?: string; error?: string; error_description?: string }
      | null
    if (!response.ok || !payload?.refresh_token) {
      const detail = [safeText(payload?.error), safeText(payload?.error_description)].filter(Boolean).join(': ')
      console.error(`[amazon-callback] token exchange failed with HTTP ${response.status}: ${detail || 'no detail'}`)
      finish('exchange-failed', detail)
      return
    }

    const store = MARKETPLACES[marketplace]
    const saved = await writeUserDocument(state.uid, 'connections', `amazon-${marketplace}`, {
      appId: `amazon-${marketplace}`,
      name: store.name,
      kind: 'store',
      account: sellingPartnerId || `${store.name} seller`,
      region: store.region,
      storefront: store.name,
      marketplace: marketplace.toUpperCase(),
      sellingPartnerId,
      status: 'Connected',
      method: 'oauth',
      connectedAt: new Date().toISOString(),
      refreshToken: payload.refresh_token,
    })

    finish(saved ? 'connected' : 'save-failed')
  } catch (error) {
    /* A throw here is what used to blank the page: answer with a page instead. */
    const name = error instanceof Error ? safeText(error.name) : ''
    console.error(`[amazon-callback] unexpected error: ${name || 'unknown'}`)
    if (origin) {
      redirect(res, `${origin}/amazon-connected?amazon=failed&marketplace=${marketplace}&selling_partner_id=${encodeURIComponent(sellingPartnerId)}&reason=${encodeURIComponent('SafeDropship could not finish the connection. Try again.')}`)
      return
    }
    htmlPage(
      res,
      'The Amazon connection could not finish',
      'Something went wrong while SafeDropship was finishing the connection. Nothing was changed on your Amazon account — open your dashboard and press Connect Amazon again.',
    )
  }
}

/** Keeps a short, plain copy of an Amazon error text for logs and the result page. No tokens or codes pass through here. */
function safeText(value: unknown) {
  return typeof value === 'string' ? value.replace(/[^A-Za-z0-9 _.,:'()-]/g, '').slice(0, 200) : ''
}

/** Reads this seller's stored Amazon connection for one marketplace. */
async function connectionFor(uid: string, marketplace: string) {
  const document = await getDocument(`users/${uid}/connections/amazon-${marketplace}`)
  const refreshToken = typeof document?.refreshToken === 'string' ? document.refreshToken : ''
  const sellerId = typeof document?.sellingPartnerId === 'string' ? document.sellingPartnerId : ''
  return { refreshToken, sellerId }
}

/** A product is only pushed when the fields Amazon requires are real values. */
function cleanItems(input: unknown): AmazonPushInput[] {
  if (!Array.isArray(input)) return []
  const clean: AmazonPushInput[] = []
  for (const entry of input) {
    const item = entry as Partial<AmazonPushInput>
    const price = Number(item.price)
    const sku = typeof item.sku === 'string' ? item.sku.trim().slice(0, 40) : ''
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 200) : ''
    if (!sku || !title || !Number.isFinite(price) || price <= 0) continue
    clean.push({
      id: typeof item.id === 'string' ? item.id : sku,
      sku,
      title,
      description: typeof item.description === 'string' ? item.description.slice(0, 2000) : '',
      price,
      quantity: Number.isFinite(Number(item.quantity)) ? Math.max(0, Math.floor(Number(item.quantity))) : 1,
      asin: typeof item.asin === 'string' ? item.asin : undefined,
      productType: typeof item.productType === 'string' ? item.productType : undefined,
    })
  }
  return clean
}

/**
 * POST /api/amazon/push
 *
 * POST { marketplace, items: [{ id, sku, title, description, price, quantity, asin? }] }
 *
 * Submits one JSON_LISTINGS_FEED for the store this account actually authorized,
 * waits briefly for Amazon's processing report, and answers with the feed id, the
 * processing status and every issue Amazon raised — per SKU. A feed still being
 * processed is answered as `submitted`, and `GET /api/amazon/feed` polls it.
 *
 * Nothing here asks the customer for a key: the refresh token was written by the
 * callback and is read from Firestore, never sent to the browser.
 */
async function push(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ marketplace?: string; items?: unknown }>(req) ?? {}
  const marketplace = marketplaceOf(body.marketplace)
  const items = cleanItems(body.items)
  if (items.length === 0) {
    send(res, 400, {
      ok: false,
      code: 'invalid_items',
      error: 'Send at least one product with a SKU, a title and a price above zero.',
    })
    return
  }
  if (items.length > 50) {
    send(res, 400, { ok: false, code: 'too_many_items', error: 'Push at most 50 products per feed.' })
    return
  }

  if (!lwaClientId() || !lwaClientSecret()) {
    send(res, 503, {
      ok: false,
      code: 'not_configured',
      error: 'Amazon listing push needs this deployment’s Amazon app credentials (AMAZON_SPAPI_CLIENT_ID / AMAZON_SPAPI_CLIENT_SECRET).',
    })
    return
  }
  if (!firestoreAdminConfigured()) {
    send(res, 503, {
      ok: false,
      code: 'storage-unavailable',
      error: 'The server cannot read the stored Amazon connection yet (FIREBASE_SERVICE_ACCOUNT_JSON is not set).',
    })
    return
  }

  const { refreshToken, sellerId } = await connectionFor(user.uid, marketplace)
  if (!refreshToken || !sellerId) {
    send(res, 409, {
      ok: false,
      code: 'not_connected',
      error: `Connect ${MARKETPLACES[marketplace].name} first — no authorized Amazon store is stored for this account.`,
    })
    return
  }

  const accessToken = await lwaAccessToken(refreshToken)
  if (!accessToken) {
    send(res, 502, {
      ok: false,
      code: 'token-failed',
      error: 'Amazon refused the store token. Re-authorize the store, then push again.',
    })
    return
  }

  const submitted = await submitListingsFeed({ accessToken, marketplace, sellerId, items })
  if (!submitted.ok) {
    send(res, 502, { ok: false, code: 'feed-failed', error: submitted.error })
    return
  }

  /* Amazon usually finishes a small feed inside ten seconds, so the answer can
     carry the real per-SKU result; a slow feed is answered as submitted and the
     browser polls /api/amazon/feed instead. */
  const deadline = Date.now() + 12_000
  let status = await feedStatus({ accessToken, marketplace, feedId: submitted.feedId })
  while (
    status.ok
    && (status.processingStatus === 'IN_QUEUE' || status.processingStatus === 'IN_PROGRESS')
    && Date.now() < deadline
  ) {
    await new Promise(resolve => setTimeout(resolve, 2000))
    status = await feedStatus({ accessToken, marketplace, feedId: submitted.feedId })
  }

  if (!status.ok) {
    send(res, 200, {
      ok: true,
      feedId: submitted.feedId,
      processingStatus: 'IN_QUEUE',
      issues: [],
      error: status.error,
    })
    return
  }

  send(res, 200, {
    ok: true,
    feedId: status.feedId,
    processingStatus: status.processingStatus,
    issues: status.issues,
    skus: items.map(item => item.sku),
  })
}

/**
 * GET /api/amazon/feed?marketplace=us&feedId=...
 *
 * The processing report for a feed this account submitted. A seller can only read
 * their own feed: the connection is looked up by the verified uid, not by a value
 * from the URL.
 */
async function feed(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ marketplace?: string; feedId?: string }>(req) ?? {}
  const marketplace = marketplaceOf(body.marketplace ?? queryString(req.query?.marketplace))
  const feedId = String(body.feedId ?? queryString(req.query?.feedId) ?? '').trim()
  if (!/^[A-Za-z0-9]{6,128}$/.test(feedId)) {
    send(res, 400, { ok: false, error: 'A valid Amazon feed id is required.' })
    return
  }

  if (!lwaClientId() || !lwaClientSecret()) {
    send(res, 503, { ok: false, code: 'not_configured', error: 'Amazon is not configured on this deployment.' })
    return
  }

  const { refreshToken } = await connectionFor(user.uid, marketplace)
  if (!refreshToken) {
    send(res, 409, { ok: false, code: 'not_connected', error: 'Connect the Amazon store first.' })
    return
  }

  const accessToken = await lwaAccessToken(refreshToken)
  if (!accessToken) {
    send(res, 502, { ok: false, code: 'token-failed', error: 'Amazon refused the store token.' })
    return
  }

  const status = await feedStatus({ accessToken, marketplace, feedId })
  if (!status.ok) {
    send(res, 502, { ok: false, error: status.error })
    return
  }
  send(res, 200, { ok: true, feedId: status.feedId, processingStatus: status.processingStatus, issues: status.issues })
}

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  connect,
  callback,
  push,
  feed,
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const route = ROUTES[routeParam(req)]
  if (!route) {
    send(res, 404, { ok: false, error: 'Unknown Amazon route.' })
    return
  }
  await route(req, res)
}
