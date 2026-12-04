/**
 * GET /api/amazon/callback?spapi_oauth_code=...&selling_partner_id=...&state=...
 *
 * Amazon redirects here after the seller approves the app. The authorization code
 * is exchanged server-side with this deployment's LWA client id + secret, and the
 * resulting refresh token is written straight to `users/{uid}/connections/amazon`
 * through the Firestore REST API. The customer never sees a token, a key or a form.
 */

import type { ApiRequest, ApiResponse } from '../_http'
import { firestoreAdminConfigured, writeUserDocument } from '../_firestore'
import { verifyState } from '../_state'

const queryString = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.trim() : ''

function redirect(res: ApiResponse, location: string) {
  res.status(302)
  res.setHeader('Location', location)
  res.setHeader('Cache-Control', 'no-store')
  res.end()
}

function callbackUrl(req: ApiRequest) {
  const configured = process.env.AMAZON_REDIRECT_URI?.trim()
  if (configured) return configured
  const host = queryString(req.headers['x-forwarded-host']) || queryString(req.headers.host)
  const proto = queryString(req.headers['x-forwarded-proto']) || 'https'
  return host ? `${proto}://${host}/api/amazon/callback` : ''
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const state = verifyState(req.query?.state)
  if (!state) {
    res.status(400)
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('This Amazon connection link expired. Go back to SafeDropship and press Connect Amazon again.')
    return
  }

  const origin = state.origin
  const failure = queryString(req.query?.error_description) || queryString(req.query?.error)
  if (failure) {
    redirect(res, `${origin}/dashboard?amazon=declined`)
    return
  }

  const code = queryString(req.query?.spapi_oauth_code) || queryString(req.query?.code)
  const sellingPartnerId = queryString(req.query?.selling_partner_id)
  const clientId = process.env.AMAZON_LWA_CLIENT_ID?.trim()
  const clientSecret = process.env.AMAZON_LWA_CLIENT_SECRET?.trim()

  if (!code) {
    redirect(res, `${origin}/dashboard?amazon=incomplete`)
    return
  }
  if (!clientId || !clientSecret) {
    redirect(res, `${origin}/dashboard?amazon=unavailable`)
    return
  }
  if (!firestoreAdminConfigured()) {
    redirect(res, `${origin}/dashboard?amazon=storage-unavailable`)
    return
  }

  try {
    const response = await fetch('https://api.amazon.com/auth/o2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: callbackUrl(req),
      }),
    })
    const payload = (await response.json().catch(() => null)) as
      | { refresh_token?: string; error_description?: string }
      | null
    if (!response.ok || !payload?.refresh_token) {
      redirect(res, `${origin}/dashboard?amazon=exchange-failed`)
      return
    }

    const saved = await writeUserDocument(state.uid, 'connections', 'amazon-us', {
      appId: 'amazon-us',
      name: 'Amazon US',
      kind: 'store',
      account: sellingPartnerId || 'Amazon seller',
      region: 'United States',
      storefront: 'Amazon US',
      method: 'oauth',
      connectedAt: new Date().toISOString(),
      refreshToken: payload.refresh_token,
    })

    redirect(res, `${origin}/dashboard?amazon=${saved ? 'connected' : 'save-failed'}`)
  } catch {
    redirect(res, `${origin}/dashboard?amazon=exchange-failed`)
  }
}
