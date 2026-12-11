/**
 * Amazon API — one serverless function for every /api/amazon/* route.
 *
 * Vercel's Hobby plan allows 12 functions per deployment, so all routes share
 * this file and `vercel.json` maps /api/amazon/<route> onto
 * /api/amazon?route=<route>.
 *
 * This app is a Private Developer app, so there is no OAuth consent redirect.
 * The backend uses this deployment's own credentials instead:
 *   AMAZON_SPAPI_APP_ID, AMAZON_SPAPI_CLIENT_ID, AMAZON_SPAPI_CLIENT_SECRET,
 *   AMAZON_SPAPI_REFRESH_TOKEN and (for listing feeds) AMAZON_SPAPI_SELLER_ID.
 *
 *  connect — POST { marketplace } → verifies the LWA token exchange
 *  push    — POST { marketplace, items } → submits a JSON_LISTINGS_FEED
 *  feed    — GET ?marketplace&feedId → that feed's processing report
 */

import { readBody, routeParam, send, type ApiRequest, type ApiResponse } from './_http.js'
import { requireUser } from './_auth.js'
import { firestoreAdminConfigured, getDocument, writeUserDocument } from './_firestore.js'
import {
  feedStatus, lwaClientId, lwaClientSecret, lwaExchange, MARKETPLACES, marketplaceOf,
  refreshTokenEnv, sellerIdEnv, submitListingsFeed, type AmazonPushInput,
} from './_amazon.js'

/**
 * POST /api/amazon/connect
 *
 * POST { marketplace } → { ok: true, connected: true, store, sellerId }
 *
 * The only check is the one that proves the credentials: this deployment's
 * refresh token is exchanged for an LWA access token. A token Amazon accepts
 * means the store is connected. If Firestore is configured, the connection is
 * saved for the signed-in account so the rest of the app can show it.
 *
 * No redirect, no consent screen, no seller password: the refresh token stays in
 * the deployment environment and is never sent to the browser.
 */
async function connect(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ marketplace?: string }>(req) ?? {}
  const marketplace = marketplaceOf(body.marketplace)

  if (!lwaClientId() || !lwaClientSecret()) {
    send(res, 503, {
      ok: false,
      code: 'not_configured',
      error: 'Amazon is not configured on this deployment (AMAZON_SPAPI_CLIENT_ID / AMAZON_SPAPI_CLIENT_SECRET).',
    })
    return
  }

  const refreshToken = refreshTokenEnv()
  if (!refreshToken) {
    send(res, 503, {
      ok: false,
      code: 'token_missing',
      error: 'AMAZON_SPAPI_REFRESH_TOKEN is not set on this deployment.',
    })
    return
  }

  const exchanged = await lwaExchange(refreshToken)
  if (!('token' in exchanged)) {
    console.error(`[amazon-connect] LWA refused the deployment token: ${exchanged.error}`)
    send(res, 502, {
      ok: false,
      code: 'token-refused',
      error: `Amazon refused the stored token (${exchanged.error}). Check AMAZON_SPAPI_CLIENT_ID, AMAZON_SPAPI_CLIENT_SECRET and AMAZON_SPAPI_REFRESH_TOKEN, then redeploy.`,
    })
    return
  }

  const store = MARKETPLACES[marketplace]
  const sellerId = sellerIdEnv()

  let saved = false
  if (firestoreAdminConfigured()) {
    saved = await writeUserDocument(user.uid, 'connections', `amazon-${marketplace}`, {
      appId: `amazon-${marketplace}`,
      name: store.name,
      kind: 'store',
      account: sellerId || `${store.name} seller`,
      region: store.region,
      storefront: store.name,
      marketplace: marketplace.toUpperCase(),
      sellingPartnerId: sellerId,
      status: 'Connected',
      method: 'private-app',
      connectedAt: new Date().toISOString(),
    })
  }

  send(res, 200, {
    ok: true,
    connected: true,
    marketplace,
    store: store.name,
    sellerId,
    sellerIdConfigured: Boolean(sellerId),
    saved,
  })
}

const queryString = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.trim() : ''

/**
 * The refresh token and seller id for this seller account.
 *
 * A connection saved by `connect` wins; the deployment environment answers when
 * nothing is stored, so a Private app works with no per-user setup at all.
 */
async function connectionFor(uid: string, marketplace: string) {
  const document = firestoreAdminConfigured()
    ? await getDocument(`users/${uid}/connections/amazon-${marketplace}`)
    : null
  const storedToken = typeof document?.refreshToken === 'string' ? document.refreshToken : ''
  const storedSeller = typeof document?.sellingPartnerId === 'string' ? document.sellingPartnerId : ''
  return {
    refreshToken: storedToken || refreshTokenEnv(),
    sellerId: storedSeller || sellerIdEnv(),
  }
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
      brand: typeof item.brand === 'string' ? item.brand : undefined,
      externalProductId: typeof item.externalProductId === 'string' ? item.externalProductId : undefined,
      bulletPoints: Array.isArray(item.bulletPoints)
        ? item.bulletPoints.filter((p: unknown): p is string => typeof p === 'string' && p.trim() !== '').map((p: string) => p.trim())
        : undefined,
      countryOfOrigin: typeof item.countryOfOrigin === 'string' ? item.countryOfOrigin : undefined,
      manufacturer: typeof item.manufacturer === 'string' ? item.manufacturer : undefined,
      material: typeof item.material === 'string' ? item.material : undefined,
      color: typeof item.color === 'string' ? item.color : undefined,
      listPrice: Number.isFinite(Number(item.listPrice)) && Number(item.listPrice) > 0 ? Number(item.listPrice) : undefined,
      numberOfItems: Number.isFinite(Number(item.numberOfItems)) && Number(item.numberOfItems) > 0 ? Math.floor(Number(item.numberOfItems)) : undefined,
      partNumber: typeof item.partNumber === 'string' ? item.partNumber : undefined,
      compatibleDevices: typeof item.compatibleDevices === 'string' ? item.compatibleDevices : undefined,
      compatiblePhoneModels: typeof item.compatiblePhoneModels === 'string' ? item.compatiblePhoneModels : undefined,
      warrantyDescription: typeof item.warrantyDescription === 'string' ? item.warrantyDescription : undefined,
    })
  }
  return clean
}

/**
 * POST /api/amazon/push
 *
 * POST { marketplace, items: [{ id, sku, title, description, price, quantity, asin? }] }
 *
 * Submits one JSON_LISTINGS_FEED for the store this deployment is authorized for,
 * waits briefly for Amazon's processing report, and answers with the feed id, the
 * processing status and every issue Amazon raised — per SKU. A feed still being
 * processed is answered as `submitted`, and `GET /api/amazon/feed` polls it.
 *
 * Nothing here asks the customer for a key: the token is read from the
 * deployment environment, never from the browser.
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

  const { refreshToken, sellerId } = await connectionFor(user.uid, marketplace)
  if (!refreshToken) {
    send(res, 409, {
      ok: false,
      code: 'not_connected',
      error: 'Amazon is not connected on this deployment yet — press Connect Amazon first.',
    })
    return
  }
  if (!sellerId) {
    send(res, 409, {
      ok: false,
      code: 'seller_id_missing',
      error: 'Add AMAZON_SPAPI_SELLER_ID (your Amazon seller ID) to this deployment, then redeploy.',
    })
    return
  }

  const exchanged = await lwaExchange(refreshToken)
  if (!('token' in exchanged)) {
    send(res, 502, {
      ok: false,
      code: 'token-failed',
      error: `Amazon refused the store token (${exchanged.error}). Check the deployment credentials, then push again.`,
    })
    return
  }
  const accessToken = exchanged.token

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
 * their own feed: the credentials are looked up by the verified uid (or the
 * deployment environment), not by a value from the URL.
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
    send(res, 409, { ok: false, code: 'not_connected', error: 'Press Connect Amazon first.' })
    return
  }

  const exchanged = await lwaExchange(refreshToken)
  if (!('token' in exchanged)) {
    send(res, 502, { ok: false, code: 'token-failed', error: `Amazon refused the store token (${exchanged.error}).` })
    return
  }
  const accessToken = exchanged.token

  const status = await feedStatus({ accessToken, marketplace, feedId })
  if (!status.ok) {
    send(res, 502, { ok: false, error: status.error })
    return
  }
  send(res, 200, { ok: true, feedId: status.feedId, processingStatus: status.processingStatus, issues: status.issues })
}

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  connect,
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
