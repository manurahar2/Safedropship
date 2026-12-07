/**
 * GET /api/shopify/callback?shop=&code=&state=&hmac=
 *
 * Shopify sends the seller back here after they approve the app. The request is
 * authenticated twice: the signed `state` proves it started from our own connect
 * route for this account, and `hmac` proves it came from Shopify with our secret.
 * The code is exchanged for an offline access token, which is written to
 * Firestore under the account and never reaches the browser.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'
import { fetchWithTimeout, send, type ApiRequest, type ApiResponse } from '../_http'
import { projectId } from '../_firestore'
import { writeUserDocument } from '../_firestore'
import { normalizeShop, shopDocumentId, shopifySecret, verifyShopState } from '../_shopify'

const param = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? ''

/** Shopify's HMAC is over the query with `hmac` removed, keys sorted. */
function validHmac(query: Record<string, string | string[] | undefined>, secret: string): boolean {
  const pairs = Object.entries(query)
    .filter(([key]) => key !== 'hmac' && key !== 'signature')
    .map(([key, value]) => [key, param(value)] as const)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&')
  const expected = createHmac('sha256', secret).update(pairs).digest('hex')
  const given = param(query.hmac).toLowerCase()
  if (!given || given.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected))
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  const query = req.query ?? {}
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
