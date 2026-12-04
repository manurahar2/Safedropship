/**
 * GET /api/suppliers/oauth/callback?supplier=<id>&code=<code>&state=<signed>
 *
 * Finishes a supplier consent flow. The state signature binds the callback to the
 * account that started it, so a pasted callback URL cannot authorize somebody
 * else's supplier. Only the authorization status is written — never a token.
 */

import { send, type ApiRequest, type ApiResponse } from '../../_http'
import { oauthCredentials, saveAuthorizedApp, supplierApp, verifySupplierState } from '../../_supplierApps'

const redirect = (res: ApiResponse, target: string) => {
  try {
    res.writeHead?.(302, { Location: target })
    res.end()
  } catch {
    send(res, 200, { ok: true, redirect: target })
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }

  const state = verifySupplierState(req.query?.state)
  if (!state) {
    send(res, 400, { ok: false, error: 'That authorization link is invalid or has expired. Start again.' })
    return
  }

  const supplierId = String(req.query?.supplier ?? '')
  if (supplierId !== state.supplier) {
    send(res, 400, { ok: false, error: 'That authorization link belongs to another supplier.' })
    return
  }

  const app = supplierApp(supplierId)
  if (!app) {
    redirect(res, `${state.origin}/my-installed-apps?authorization=unsupported`)
    return
  }

  const code = String(req.query?.code ?? '').trim()
  if (!code) {
    redirect(res, `${state.origin}/my-installed-apps?authorization=declined`)
    return
  }

  const credentials = oauthCredentials(app)
  if (!credentials) {
    redirect(res, `${state.origin}/my-installed-apps?authorization=unavailable`)
    return
  }

  // Prove the code with the supplier before unlocking anything.
  try {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      redirect_uri: `${state.origin.replace(/\/$/, '')}/api/suppliers/oauth/callback?supplier=${app.id}`,
    })
    const response = await fetch(app.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
    })
    if (!response.ok) {
      redirect(res, `${state.origin}/my-installed-apps?authorization=exchange-failed`)
      return
    }
  } catch {
    redirect(res, `${state.origin}/my-installed-apps?authorization=exchange-failed`)
    return
  }

  const saved = await saveAuthorizedApp(state.uid, app.id, { method: 'oauth' })
  redirect(
    res,
    `${state.origin}/my-installed-apps?${saved ? `authorized=${encodeURIComponent(app.id)}` : 'authorization=save-failed'}`,
  )
}
