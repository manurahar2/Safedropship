/**
 * GET /api/amazon/connect?uid=...&origin=...
 *
 * Step one of the 1-click Amazon connection. Nothing is asked of the customer:
 * the signed-in app sends its Firebase uid and origin, this route signs them into
 * the OAuth `state` and bounces the browser to Seller Central's consent screen.
 * The Amazon app id lives only in this deployment's environment.
 */

import type { ApiRequest, ApiResponse } from '../_http'
import { signState } from '../_state'

const appId = () =>
  process.env.AMAZON_APP_ID?.trim()
  || process.env.AMAZON_CLIENT_ID?.trim()
  || ''

function redirect(res: ApiResponse, location: string) {
  res.status(302)
  res.setHeader('Location', location)
  res.setHeader('Cache-Control', 'no-store')
  res.end()
}

export default function handler(req: ApiRequest, res: ApiResponse) {
  const uid = typeof req.query?.uid === 'string' ? req.query.uid.trim() : ''
  const origin = typeof req.query?.origin === 'string' ? req.query.origin.trim() : ''
  const safeOrigin = /^https?:\/\/[^/]+$/.test(origin) ? origin : ''

  if (!uid || !safeOrigin) {
    res.status(400)
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('Missing account. Open SafeDropship, sign in, then press Connect Amazon again.')
    return
  }

  const applicationId = appId()
  if (!applicationId) {
    redirect(res, `${safeOrigin}/dashboard?amazon=unavailable`)
    return
  }

  const consent = new URL('https://sellercentral.amazon.com/apps/authorize/consent')
  consent.searchParams.set('application_id', applicationId)
  consent.searchParams.set('state', signState({ uid, origin: safeOrigin }))
  consent.searchParams.set('version', 'beta')
  redirect(res, consent.toString())
}
