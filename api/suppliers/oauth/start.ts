/**
 * GET /api/suppliers/oauth/start?supplier=<id>&origin=<app origin>
 *
 * Step 2 of the connection flow. The caller is authenticated with a Firebase ID
 * token; the signed `state` carries their uid, so the callback can only ever
 * finish an authorization for the account that started it.
 *
 * Answers one of:
 *   { mode: 'oauth', url }     — the supplier's official consent screen
 *   { mode: 'bridge', loginUrl, name } — guided sign-in when the deployment has
 *                                no OAuth keys for that supplier
 *
 * The customer never supplies, sees or stores an API key on either path.
 */

import { send, type ApiRequest, type ApiResponse } from '../../_http'
import { requireUser } from '../../_auth'
import {
  appMeta, callbackUrl, oauthCredentials, signSupplierState, supplierApp,
} from '../../_supplierApps'

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const supplierId = String(req.query?.supplier ?? '').trim()
  const meta = appMeta(supplierId)
  if (!meta) {
    send(res, 400, { ok: false, error: 'That supplier app is not available.' })
    return
  }

  const app = supplierApp(supplierId)
  const suppliedOrigin = String(req.query?.origin ?? '').trim()
  const origin = /^https?:\/\/[^/]+$/.test(suppliedOrigin)
    ? suppliedOrigin
    : (process.env.APP_ORIGIN?.trim() || process.env.VERCEL_URL?.trim() ? (process.env.APP_ORIGIN?.trim() || `https://${process.env.VERCEL_URL?.trim()}`) : '')
  if (!/^https?:\/\/[^/]+$/.test(origin)) {
    send(res, 400, { ok: false, error: 'A valid app origin is required to authorize a supplier.' })
    return
  }

  const credentials = app ? oauthCredentials(app) : null
  if (app && credentials) {
    const url = new URL(app.authorizeUrl)
    url.searchParams.set('client_id', credentials.clientId)
    url.searchParams.set('redirect_uri', callbackUrl(app, origin))
    url.searchParams.set('response_type', 'code')
    url.searchParams.set('scope', app.scope)
    url.searchParams.set('state', signSupplierState({ uid: user.uid, supplier: app.id, origin }))
    send(res, 200, { ok: true, mode: 'oauth', url: url.toString() })
    return
  }

  send(res, 200, {
    ok: true,
    mode: 'bridge',
    loginUrl: meta.loginUrl,
    name: meta.name,
    reason: app ? 'oauth_not_configured' : 'no_public_api',
  })
}
