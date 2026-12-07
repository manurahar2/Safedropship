/**
 * Shopify API — one serverless function for every /api/shopify/* route.
 *
 * Vercel's Hobby plan allows 12 functions per deployment, so the five routes
 * share this file and `vercel.json` maps /api/shopify/<route> onto
 * /api/shopify?route=<route>. The public callback URL is unchanged, so the
 * redirect URI registered with Shopify keeps working.
 *
 *  connect    — POST { shop, origin } → the consent URL
 *  callback   — GET ?shop&code&state&hmac → verifies, stores the offline token
 *  status     — GET → the stores this account has really authorized
 *  push       — POST { shop, items } → publishes products to the store
 *  disconnect — POST { shop } → forgets the stored token
 */

import { createHmac, timingSafeEqual } from 'node:crypto'
import { fetchWithTimeout, readBody, routeParam, send, type ApiRequest, type ApiResponse } from './_http.js'
import { requireUser } from './_auth.js'
import { projectId, writeUserDocument } from './_firestore.js'
import {
  forgetShopConnection, normalizeShop, readShopConnection, shopConnections,
  shopDocumentId, shopifyGraphql, shopifyKey, shopifyScopes, shopifySecret,
  signShopState, verifyShopState,
} from './_shopify.js'

/**
 * POST /api/shopify/connect
 *
 * { shop, origin } → { ok: true, url }
 *
 * The caller is verified server-side, so the uid inside the signed OAuth state
 * is the authenticated account. The shop domain is validated before it is put in
 * the consent URL, so this route cannot be used to redirect anywhere else.
 */
async function connect(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ shop?: string; origin?: string }>(req) ?? {}
  const origin = String(body.origin ?? '').trim()
  if (!/^https?:\/\/[^/]+$/.test(origin)) {
    send(res, 400, { ok: false, error: 'A valid app origin is required.' })
    return
  }

  const shop = normalizeShop(body.shop)
  if (!shop) {
    send(res, 400, {
      ok: false,
      error: 'Enter the store address, for example my-store.myshopify.com or just my-store.',
    })
    return
  }

  const clientId = shopifyKey()
  if (!clientId) {
    send(res, 503, {
      ok: false,
      code: 'not_configured',
      error: 'Shopify connection is not switched on for this deployment yet.',
    })
    return
  }

  const redirectUri = process.env.SHOPIFY_REDIRECT_URI?.trim() || `${origin}/api/shopify/callback`
  const consent = new URL(`https://${shop}/admin/oauth/authorize`)
  consent.searchParams.set('client_id', clientId)
  consent.searchParams.set('scope', shopifyScopes())
  consent.searchParams.set('redirect_uri', redirectUri)
  consent.searchParams.set('state', signShopState({ uid: user.uid, origin, shop }))

  send(res, 200, { ok: true, url: consent.toString(), shop })
}

const param = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? ''

/** Shopify's HMAC is over the query with `hmac` removed, keys sorted. */
function validHmac(query: Record<string, string | string[] | undefined>, secret: string): boolean {
  const pairs = Object.entries(query)
    .filter(([key]) => key !== 'hmac' && key !== 'signature' && key !== 'route')
    .map(([key, value]) => [key, param(value)] as const)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&')
  const expected = createHmac('sha256', secret).update(pairs).digest('hex')
  const given = param(query.hmac).toLowerCase()
  if (!given || given.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected))
}

/**
 * GET /api/shopify/callback?shop=&code=&state=&hmac=
 *
 * Shopify sends the seller back here after they approve the app. The request is
 * authenticated twice: the signed `state` proves it started from our own connect
 * route for this account, and `hmac` proves it came from Shopify with our secret.
 * The code is exchanged for an offline access token, which is written to
 * Firestore under the account and never reaches the browser.
 */
async function callback(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  const query = { ...(req.query ?? {}) }
  delete query.route
  const shop = normalizeShop(param(query.shop))
  const secret = shopifySecret()
  const state = verifyShopState(param(query.state))

  if (!shop || !state || state.shop !== shop) {
    send(res, 400, { ok: false, error: 'This Shopify return link is invalid or has expired. Start the connection again.' })
    return
  }
  if (!secret || !validHmac(query, secret)) {
    send(res, 403, { ok: false, error: 'Shopify signature check failed. Start the connection again.' })
    return
  }

  const code = param(query.code)
  if (!code) {
    send(res, 400, { ok: false, error: 'Shopify did not return an authorization code. Start the connection again.' })
    return
  }

  try {
    const response = await fetchWithTimeout(
      `https://${shop}/admin/oauth/access_token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          client_id: process.env.SHOPIFY_API_KEY?.trim() ?? '',
          client_secret: secret,
          code,
        }),
      },
      12000,
    )
    const payload = (await response.json().catch(() => null)) as
      | { access_token?: string; scope?: string; error_description?: string }
      | null
    if (!response.ok || !payload?.access_token) {
      send(res, 502, {
        ok: false,
        error: payload?.error_description || `Shopify refused the token exchange (${response.status}).`,
      })
      return
    }

    const saved = await writeUserDocument(state.uid, 'connections', shopDocumentId(shop), {
      appId: 'shopify',
      kind: 'store',
      name: shop.replace(/\.myshopify\.com$/, ''),
      account: shop,
      method: 'oauth',
      shop,
      scope: payload.scope ?? '',
      token: payload.access_token,
      connectedAt: new Date().toISOString(),
    })
    if (!saved) {
      send(res, 503, {
        ok: false,
        error: `The store approved the app but the server could not save the token (Firestore project ${projectId()} is not writable). Set FIREBASE_SERVICE_ACCOUNT_JSON, then connect again.`,
      })
      return
    }

    res.status(302)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Location', `${state.origin}/dashboard?shopify=connected&shop=${shop}`)
    res.end()
  } catch (error) {
    send(res, 502, {
      ok: false,
      error: error instanceof Error ? error.message : 'The Shopify token exchange did not answer.',
    })
  }
}

/**
 * GET /api/shopify/status
 *
 * Lists the Shopify stores this account has actually authorized, so the Import
 * List can tell a real push target apart from a store that was only typed in.
 * Tokens never leave the server: only the shop, label and connect time are sent.
 */
async function status(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const shops = await shopConnections(user.uid)
  send(res, 200, { ok: true, configured: Boolean(shopifyKey()), shops })
}

type PushItem = {
  id?: string
  title?: string
  description?: string
  price?: number
  image?: string
  sku?: string
}

type PushResult = {
  id: string
  ok: boolean
  productId?: string
  handle?: string
  error?: string
}

const PRODUCT_SET = `
mutation PushProduct($input: ProductSetInput!) {
  productSet(input: $input, synchronous: true) {
    product { id handle title }
    userErrors { field message }
  }
}`

type ProductSetData = {
  productSet?: {
    product?: { id: string; handle: string; title: string } | null
    userErrors?: { field?: string[]; message: string }[]
  } | null
}

const MAX_ITEMS = 20

/**
 * POST /api/shopify/push
 *
 * Body: { shop: string, items: [{ id, title, description, price, image?, sku? }] }
 *
 * Publishes the staged import list to the seller's own Shopify store with the
 * token stored by the OAuth callback. Nothing is created through an unauthenticated
 * path: the caller must be signed in and must own that shop connection.
 *
 * One `productSet` call per product creates the title, description, price, SKU and
 * photo together, so a half-published product cannot be left behind.
 */
async function push(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  if (!shopifyKey()) {
    send(res, 503, { ok: false, code: 'not_configured', error: 'Shopify is not switched on for this deployment yet.' })
    return
  }

  const body = readBody<{ shop?: string; items?: PushItem[] }>(req) ?? {}
  const shop = normalizeShop(body.shop)
  const items = Array.isArray(body.items) ? body.items.slice(0, MAX_ITEMS) : []
  if (!shop) {
    send(res, 400, { ok: false, error: 'Choose the Shopify store to publish to.' })
    return
  }
  if (items.length === 0) {
    send(res, 400, { ok: false, error: 'Select at least one product to push.' })
    return
  }

  const connection = await readShopConnection(user.uid, shop)
  if (!connection?.token) {
    send(res, 409, {
      ok: false,
      code: 'not_connected',
      error: `Reconnect ${shop.replace(/\.myshopify\.com$/, '')} with Shopify — this account has no stored access token for it.`,
    })
    return
  }

  const results: PushResult[] = []
  for (const item of items) {
    const id = String(item.id ?? '')
    const title = String(item.title ?? '').trim()
    const price = Number(item.price)
    if (title.length < 5) {
      results.push({ id, ok: false, error: 'The title needs at least 5 characters.' })
      continue
    }
    if (!(price > 0)) {
      results.push({ id, ok: false, error: 'The selling price must be above zero.' })
      continue
    }

    const input: Record<string, unknown> = {
      title,
      descriptionHtml: String(item.description ?? '').trim(),
      status: 'ACTIVE',
      vendor: 'Safe Dropship',
      productOptions: [{ name: 'Title', values: [{ name: 'Default Title' }] }],
      variants: [{
        price: price.toFixed(2),
        sku: String(item.sku ?? '').trim() || undefined,
        optionValues: [{ optionName: 'Title', name: 'Default Title' }],
      }],
    }
    if (item.image) {
      input.files = [{ originalSource: String(item.image), alt: title, contentType: 'IMAGE' }]
    }

    const reply = await shopifyGraphql<ProductSetData>(shop, connection.token, PRODUCT_SET, { input })
    if (!reply.ok) {
      const reason = reply.errors?.[0]?.message
        || (reply.status === 401 ? 'Shopify rejected the stored token — reconnect the store.' : `Shopify answered ${reply.status}.`)
      results.push({ id, ok: false, error: reason })
      continue
    }

    const problems = reply.data?.productSet?.userErrors ?? []
    const product = reply.data?.productSet?.product
    if (problems.length > 0 || !product) {
      results.push({
        id,
        ok: false,
        error: problems[0]?.message ?? 'Shopify did not create the product.',
      })
      continue
    }
    results.push({ id, ok: true, productId: product.id, handle: product.handle })
  }

  const pushed = results.filter(result => result.ok).length
  send(res, 200, {
    ok: pushed > 0 || results.length === 0,
    shop,
    pushed,
    failed: results.length - pushed,
    results,
  })
}

/**
 * POST /api/shopify/disconnect
 *
 * Body: { shop: string }
 *
 * Clears the stored access token for this account's shop. The seller can revoke
 * the app on Shopify's side too; this makes the disconnect take effect here
 * immediately, so a later push cannot reuse the old token.
 */
async function disconnect(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const shop = normalizeShop((readBody<{ shop?: string }>(req) ?? {}).shop)
  if (!shop) {
    send(res, 400, { ok: false, error: 'Which store should be disconnected?' })
    return
  }
  const cleared = await forgetShopConnection(user.uid, shop)
  send(res, cleared ? 200 : 503, {
    ok: cleared,
    error: cleared ? undefined : 'The stored token could not be cleared — Firestore is not configured on this deployment.',
  })
}

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  connect,
  callback,
  status,
  push,
  disconnect,
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const route = ROUTES[routeParam(req)]
  if (!route) {
    send(res, 404, { ok: false, error: 'Unknown Shopify route.' })
    return
  }
  await route(req, res)
}
