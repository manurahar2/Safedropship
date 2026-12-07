/**
 * GET /api/shopify/status
 *
 * Lists the Shopify stores this account has actually authorized, so the Import
 * List can tell a real push target apart from a store that was only typed in.
 * Tokens never leave the server: only the shop, label and connect time are sent.
 */

import { send, type ApiRequest, type ApiResponse } from '../_http'
import { requireUser } from '../_auth'
import { shopifyKey, shopConnections } from '../_shopify'

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const shops = await shopConnections(user.uid)
  send(res, 200, { ok: true, configured: Boolean(shopifyKey()), shops })
}
