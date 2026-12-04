/**
 * /api/amazon/connect
 *
 * POST { origin } → { ok: true, url } (preferred: the browser sends its Firebase
 * ID token in the Authorization header, so no token ever appears in a URL).
 *
 * The caller is verified server-side, so the uid inside the signed OAuth `state`
 * is the authenticated account — never a value the browser chooses. The Amazon
 * app id lives only in this deployment's environment.
 */

import { send, readBody, type ApiRequest, type ApiResponse } from '../_http'
import { requireUser } from '../_auth'
import { signState } from '../_state'

const appId = () =>
  process.env.AMAZON_APP_ID?.trim()
  || process.env.AMAZON_CLIENT_ID?.trim()
  || ''

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ origin?: string }>(req) ?? {}
  const origin = String(body.origin ?? '').trim()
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
  consent.searchParams.set('state', signState({ uid: user.uid, origin }))
  consent.searchParams.set('version', 'beta')

  send(res, 200, { ok: true, url: consent.toString() })
}
