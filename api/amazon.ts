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
import { autofillProduct, probeDefinitions, type SupplierProduct } from './_amazonAutofill.js'
import { openRouterReady } from './_openrouter.js'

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

/**
 * Attributes worked out earlier by the Auto-fill button.
 * Only `key: [value]` pairs are kept, so nothing else can reach the feed body.
 */
function cleanAttributes(input: unknown): Record<string, unknown[]> | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
  const out: Record<string, unknown[]> = {}
  for (const [key, value] of Object.entries(input as Record<string, unknown>).slice(0, 40)) {
    const name = key.trim()
    if (!/^[a-z0-9_]{2,60}$/.test(name)) continue
    const rows = (Array.isArray(value) ? value : [value])
      .filter(row => row && typeof row === 'object' && !Array.isArray(row))
      .slice(0, 8)
    if (rows.length > 0) out[name] = rows
  }
  return Object.keys(out).length > 0 ? out : undefined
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
      quantity: Number.isFinite(Number(item.quantity)) && Number(item.quantity) >= 1
        ? Math.max(1, Math.floor(Number(item.quantity)))
        : 1,
      asin: typeof item.asin === 'string' ? item.asin : undefined,
      productType: typeof item.productType === 'string' ? item.productType : undefined,
      brand: typeof item.brand === 'string' && item.brand.trim() !== '' 
        ? item.brand 
        : 'Generic',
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
      extraAttributes: cleanAttributes(item.extraAttributes),
    })
  }
  return clean
}

/** The supplier product the browser sends for autofill, cleaned to what is used. */
function cleanProduct(input: unknown): SupplierProduct | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Record<string, unknown>
  const text = (value: unknown, max = 2000) => (typeof value === 'string' ? value.trim().slice(0, max) : undefined)
  const title = text(raw.title, 500)
  if (!title) return null
  const specs: Record<string, string> = {}
  if (raw.specs && typeof raw.specs === 'object') {
    for (const [key, value] of Object.entries(raw.specs as Record<string, unknown>).slice(0, 20)) {
      if (typeof value !== 'string' || !value.trim()) continue
      specs[String(key).slice(0, 60)] = value.trim().slice(0, 200)
    }
  }
  const price = Number(raw.price)
  return {
    title,
    description: text(raw.description),
    price: Number.isFinite(price) && price > 0 ? price : undefined,
    category: text(raw.category, 120),
    brand: text(raw.brand, 100),
    material: text(raw.material, 120),
    color: text(raw.color, 80),
    supplier: text(raw.supplier, 120),
    countryOfOrigin: text(raw.countryOfOrigin, 2),
    specs,
  }
}

/**
 * Fills the Amazon fields of one item from its supplier data.
 *
 * The product type the item already has is kept, so a seller who chose one is
 * never overridden; only its required attributes are filled.
 */
async function fillItem(
  item: AmazonPushInput,
  accessToken: string,
  marketplace: string,
): Promise<{ item: AmazonPushInput; productType: string; missing: string[]; filled: number; note?: string }> {
  const filled = await autofillProduct({
    accessToken,
    marketplace,
    productType: item.productType,
    product: {
      title: item.title,
      description: item.description,
      price: item.price,
      brand: item.brand,
      material: item.material,
      color: item.color,
    },
  })
  if (!filled.ok) return { item, productType: item.productType ?? 'PRODUCT', missing: [], filled: 0, note: filled.error }
  return {
    item: {
      ...item,
      productType: item.productType || filled.result.productType,
      extraAttributes: { ...filled.result.attributes, ...item.extraAttributes },
    },
    productType: item.productType || filled.result.productType,
    missing: filled.result.missing,
    filled: filled.result.fields.length,
    note: filled.result.note,
  }
}

/**
 * POST /api/amazon/autofill
 *
 * POST { marketplace, product: { title, description, price, brand, supplier, specs } }
 *
 * Answers the Amazon product type Amazon says fits the product, every required
 * attribute of that type, and the values filled from the supplier data and from
 * OpenRouter. Nothing is pushed: the caller can read the fields first.
 */
async function autofill(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ marketplace?: string; products?: unknown; product?: unknown; productType?: string; debug?: boolean; keywords?: string }>(req) ?? {}
  const marketplace = marketplaceOf(body.marketplace)
  /* One product or a batch: a batch keeps every product inside one function call,
     and the time budget below leaves room for the reply. */
  const raw = Array.isArray(body.products) ? body.products.slice(0, 20) : [body.product]
  const products = raw.map(cleanProduct)
  if (products.every(product => !product)) {
    send(res, 400, { ok: false, code: 'invalid_product', error: 'Send a product with at least a title.' })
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

  if (body.debug === true) {
    const probe = await probeDefinitions({
      accessToken: exchanged.token,
      marketplace,
      keywords: typeof body.keywords === 'string' ? body.keywords : undefined,
      productType: typeof body.productType === 'string' ? body.productType : undefined,
    })
    send(res, 200, { ok: true, probe })
    return
  }

  /* Amazon's definition calls and OpenRouter are slow, so the loop stops before
     the function limit and names the products it did not reach. */
  const deadline = Date.now() + 240_000
  const results: unknown[] = []
  for (const product of products) {
    if (!product) {
      results.push({ ok: false, error: 'A product needs at least a title.' })
      continue
    }
    if (Date.now() > deadline) {
      results.push({ ok: false, title: product.title, error: 'out_of_time' })
      continue
    }
    const filled = await autofillProduct({
      accessToken: exchanged.token,
      marketplace,
      product,
      productType: typeof body.productType === 'string' ? body.productType : undefined,
    })
    results.push(filled.ok
      ? {
          ok: true,
          title: product.title,
          ai: filled.result.ai,
          model: filled.result.model,
          productType: filled.result.productType,
          candidates: filled.result.candidates,
          fields: filled.result.fields,
          attributes: filled.result.attributes,
          missing: filled.result.missing,
          note: filled.result.note,
        }
      : { ok: false, title: product.title, error: filled.error })
  }
  send(res, 200, { ok: true, aiConfigured: openRouterReady(), results })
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

  const body = readBody<{ marketplace?: string; items?: unknown; autoFill?: boolean }>(req) ?? {}
  const marketplace = marketplaceOf(body.marketplace)
  let items = cleanItems(body.items)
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

  /* autofill: true fills the Amazon fields of each item before the feed is built,
     one item at a time so the product type definitions stay inside the rate limit. */
  const filled: { sku: string; productType: string; missing: string[]; fields: number; note?: string }[] = []
  let issuesNote: string | undefined
  /* Products the budget did not reach. They are answered to the caller, which
     sends them again in the next call — that is the batching. */
  const leftover: { sku: string; title: string }[] = []
  if (body.autoFill === true) {
    const done: AmazonPushInput[] = []
    const deadline = Date.now() + 200_000
    for (const [index, item] of items.entries()) {
      if (Date.now() > deadline) {
        leftover.push({ sku: item.sku, title: item.title })
        continue
      }
      const result = await fillItem(item, accessToken, marketplace)
      done.push(result.item)
      filled.push({ sku: item.sku, productType: result.productType, missing: result.missing, fields: result.filled, note: result.note })
      if (result.note) issuesNote = result.note
      if (index === items.length - 1) issuesNote = issuesNote ?? undefined
    }
    items = done
    if (items.length === 0) {
      send(res, 202, {
        ok: true,
        processingStatus: 'IN_QUEUE',
        issues: [],
        autofill: filled,
        pending: leftover,
        error: 'Amazon autofill ran out of time before any product was ready. Send the list again.',
      })
      return
    }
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
    ...(filled.length ? { autofill: filled } : {}),
    ...(issuesNote ? { autofillNote: issuesNote } : {}),
    ...(leftover.length ? { pending: leftover } : {}),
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
  autofill,
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const route = ROUTES[routeParam(req)]
  if (!route) {
    send(res, 404, { ok: false, error: 'Unknown Amazon route.' })
    return
  }
  await route(req, res)
}
