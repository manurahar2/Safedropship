/**
 * POST /api/shopify/disconnect
 *
 * Body: { shop: string }
 *
 * Clears the stored access token for this account's shop. The seller can revoke
 * the app on Shopify's side too; this makes the disconnect take effect here
 * immediately, so a later push cannot reuse the old token.
 */

import { readBody, send, type ApiRequest, type ApiResponse } from '../_http'
import { requireUser } from '../_auth'
import { forgetShopConnection, normalizeShop } from '../_shopify'

export default async function handler(req: ApiRequest, res: ApiResponse) {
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
