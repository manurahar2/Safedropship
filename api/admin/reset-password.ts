/**
 * POST /api/admin/reset-password — { email }
 *
 * Generates a Firebase password-reset link server-side with the service account
 * and asks Identity Platform to email it. This is the safe equivalent of an admin
 * "show password" button: the owner can restore access without any password ever
 * being stored or readable.
 */

import { send, readBody, type ApiRequest, type ApiResponse } from '../_http'
import { requireAdmin } from '../_auth'
import { identityToken, projectId } from '../_firestore'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  if (!(await requireAdmin(req, res))) return

  const body = readBody<{ email?: string }>(req) ?? {}
  const email = String(body.email ?? '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) {
    send(res, 400, { ok: false, error: 'A valid email address is required.' })
    return
  }

  const token = await identityToken()
  if (!token) {
    send(res, 503, { ok: false, error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured on this deployment.' })
    return
  }

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${projectId()}/accounts:sendOobCode`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestType: 'PASSWORD_RESET', email }),
      },
    )
    const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null
    if (!response.ok) {
      send(res, 502, { ok: false, error: payload?.error?.message || 'Firebase could not send the reset email.' })
      return
    }
    send(res, 200, { ok: true, message: `Password reset email sent to ${email}.` })
  } catch {
    send(res, 502, { ok: false, error: 'Firebase could not be reached.' })
  }
}
