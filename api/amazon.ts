/**
 * Amazon API — one serverless function for /api/amazon/connect and
 * /api/amazon/callback.
 *
 * Vercel's Hobby plan allows 12 functions per deployment, so both routes share
 * this file and `vercel.json` maps /api/amazon/<route> onto
 * /api/amazon?route=<route>. The callback URL stays identical, so the redirect
 * URI registered with Amazon Seller Central keeps working.
 */

import { readBody, routeParam, send, type ApiRequest, type ApiResponse } from './_http'
import { requireUser } from './_auth'
import { signState, verifyState } from './_state'
import { firestoreAdminConfigured, writeUserDocument } from './_firestore'

/** The marketplaces this app can register a store for. */
const MARKETPLACES: Record<string, { name: string; region: string }> = {
  us: { name: 'Amazon US', region: 'United States' },
  uk: { name: 'Amazon UK', region: 'United Kingdom' },
  ca: { name: 'Amazon CA', region: 'Canada' },
  de: { name: 'Amazon DE', region: 'Germany' },
  in: { name: 'Amazon IN', region: 'India' },
}

const marketplaceOf = (value: unknown) => {
  const code = String(value ?? '').trim().toLowerCase()
  return code in MARKETPLACES ? code : 'us'
}

/* The AMAZON_SPAPI_* names are the documented ones; the older names keep working
   so an existing deployment does not have to be reconfigured. */
const appId = () =>
  process.env.AMAZON_SPAPI_APP_ID?.trim()
  || process.env.AMAZON_APP_ID?.trim()
  || process.env.AMAZON_SPAPI_CLIENT_ID?.trim()
  || process.env.AMAZON_CLIENT_ID?.trim()
  || ''

const lwaClientId = () =>
  process.env.AMAZON_SPAPI_CLIENT_ID?.trim()
  || process.env.AMAZON_LWA_CLIENT_ID?.trim()
  || process.env.AMAZON_CLIENT_ID?.trim()
  || ''

const lwaClientSecret = () =>
  process.env.AMAZON_SPAPI_CLIENT_SECRET?.trim()
  || process.env.AMAZON_LWA_CLIENT_SECRET?.trim()
  || process.env.AMAZON_CLIENT_SECRET?.trim()
  || ''

/**
 * POST /api/amazon/connect
 *
 * POST { origin } → { ok: true, url } (the browser sends its Firebase ID token in
 * the Authorization header, so no token ever appears in a URL).
 *
 * The caller is verified server-side, so the uid inside the signed OAuth `state`
 * is the authenticated account — never a value the browser chooses. The Amazon
 * app id lives only in this deployment's environment.
 */
async function connect(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ origin?: string; marketplace?: string }>(req) ?? {}
  const origin = String(body.origin ?? '').trim()
  const marketplace = marketplaceOf(body.marketplace)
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
  consent.searchParams.set('state', signState({ uid: user.uid, origin, marketplace }))
  consent.searchParams.set('version', 'beta')

  send(res, 200, { ok: true, url: consent.toString() })
}

const queryString = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.trim() : ''

function redirect(res: ApiResponse, location: string) {
  res.status(302)
  res.setHeader('Location', location)
  res.setHeader('Cache-Control', 'no-store')
  res.end()
}

function callbackUrl(req: ApiRequest) {
  const configured = process.env.AMAZON_SPAPI_REDIRECT_URI?.trim() || process.env.AMAZON_REDIRECT_URI?.trim()
  if (configured) return configured
  const host = queryString(req.headers['x-forwarded-host']) || queryString(req.headers.host)
  const proto = queryString(req.headers['x-forwarded-proto']) || 'https'
  return host ? `${proto}://${host}/api/amazon/callback` : ''
}

/**
 * GET /api/amazon/callback?spapi_oauth_code=...&selling_partner_id=...&state=...
 *
 * Amazon redirects here after the seller approves the app. The authorization code
 * is exchanged server-side with this deployment's LWA client id + secret, and the
 * resulting refresh token is written straight to `users/{uid}/connections/amazon`
 * through the Firestore REST API. The customer never sees a token, a key or a form.
 */
async function callback(req: ApiRequest, res: ApiResponse) {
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
  const marketplace = marketplaceOf(state.marketplace)
  const clientId = lwaClientId()
  const clientSecret = lwaClientSecret()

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

    const store = MARKETPLACES[marketplace]
    const saved = await writeUserDocument(state.uid, 'connections', `amazon-${marketplace}`, {
      appId: `amazon-${marketplace}`,
      name: store.name,
      kind: 'store',
      account: sellingPartnerId || `${store.name} seller`,
      region: store.region,
      storefront: store.name,
      marketplace: marketplace.toUpperCase(),
      sellingPartnerId,
      status: 'Connected',
      method: 'oauth',
      connectedAt: new Date().toISOString(),
      refreshToken: payload.refresh_token,
    })

    const query = `marketplace=${marketplace}&selling_partner_id=${encodeURIComponent(sellingPartnerId)}`
    redirect(res, `${origin}/dashboard?amazon=${saved ? 'connected' : 'save-failed'}&${query}`)
  } catch {
    redirect(res, `${origin}/dashboard?amazon=exchange-failed`)
  }
}

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  connect,
  callback,
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const route = ROUTES[routeParam(req)]
  if (!route) {
    send(res, 404, { ok: false, error: 'Unknown Amazon route.' })
    return
  }
  await route(req, res)
}
