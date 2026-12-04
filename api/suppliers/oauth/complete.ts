/**
 * POST /api/suppliers/oauth/complete — { supplier, account? }
 *
 * Step 3 of the guided flow. The customer signed in on the supplier's own page
 * (opened by the bridge, optionally assisted by the SafeDropship extension) and
 * pressed "Confirm & Authorize". The server records that authorization against
 * the verified account.
 *
 * This route stores no credential: it is a record of the customer's confirmation,
 * not a captured session.
 */

import { send, readBody, type ApiRequest, type ApiResponse } from '../../_http'
import { requireUser } from '../../_auth'
import { appMeta, saveAuthorizedApp } from '../../_supplierApps'

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ supplier?: string; account?: string }>(req) ?? {}
  const supplierId = String(body.supplier ?? '').trim()
  const meta = appMeta(supplierId)
  if (!meta) {
    send(res, 400, { ok: false, error: 'That supplier app is not available.' })
    return
  }

  const account = String(body.account ?? '').trim().slice(0, 80)
  const saved = await saveAuthorizedApp(user.uid, supplierId, {
    method: 'guided',
    account: account || 'Supplier account',
  })
  if (!saved) {
    send(res, 503, { ok: false, error: 'Authorization could not be recorded on this deployment yet.' })
    return
  }

  send(res, 200, {
    ok: true,
    supplier: supplierId,
    status: 'authorized',
    authorizedAt: new Date().toISOString(),
  })
}
