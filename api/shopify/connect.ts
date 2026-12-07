/**
 * POST /api/shopify/connect
 *
 * { shop, origin } → { ok: true, url }
 *
 * The caller is verified server-side, so the uid inside the signed OAuth state
 * is the authenticated account. The shop domain is validated before it is put in
 * the consent URL, so this route cannot be used to redirect anywhere else.
 */

import { readBody, send, type ApiRequest, type ApiResponse } from '../_http'
import { requireUser } from '../_auth'
import {
  normalizeShop, shopifyKey, shopifyScopes, signShopState,
} from '../_shopify'

export default async function handler(req: ApiRequest, res: ApiResponse) {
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
