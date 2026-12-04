/**
 * POST /api/admin/toggle-block — { uid, blocked }
 *
 * Blocks or unblocks one customer, server-side only:
 *  1. writes `isBlocked` on users/{uid} (Firestore rules forbid the user from
 *     changing it themselves),
 *  2. disables or re-enables the Firebase account,
 *  3. sets `validSince`, which revokes every existing refresh token so a blocked
 *     session cannot keep calling the API.
 */

import { send, readBody, type ApiRequest, type ApiResponse } from '../_http'
import { isAdminEmail, requireAdmin } from '../_auth'
import { getDocument, identityToken, projectId, setDocument } from '../_firestore'

type Body = { uid?: string; blocked?: boolean }

const identityBase = () =>
  `https://identitytoolkit.googleapis.com/v1/projects/${projectId()}/accounts:update`

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const admin = await requireAdmin(req, res)
  if (!admin) return

  const body = readBody<Body>(req) ?? {}
  const uid = String(body.uid ?? '').trim()
  const blocked = body.blocked === true
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(uid)) {
    send(res, 400, { ok: false, error: 'A valid customer id is required.' })
    return
  }
  if (uid === admin.uid) {
    send(res, 400, { ok: false, error: 'The owner account cannot block itself.' })
    return
  }

  const target = await getDocument(`users/${uid}`)
  if (target && isAdminEmail(String(target.email ?? ''))) {
    send(res, 403, { ok: false, error: 'That account belongs to the owner.' })
    return
  }

  const stored = await setDocument(`users/${uid}`, {
    isBlocked: blocked,
    blockedAt: blocked ? new Date().toISOString() : '',
    updatedAt: new Date().toISOString(),
  })
  if (!stored) {
    send(res, 503, { ok: false, error: 'Firestore could not be updated. Check the service account.' })
    return
  }

  let firebaseUpdated = false
  const token = await identityToken()
  if (token) {
    try {
      const response = await fetch(identityBase(), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          localId: uid,
          disableUser: blocked,
          validSince: String(Math.floor(Date.now() / 1000)),
        }),
      })
      firebaseUpdated = response.ok
    } catch {
      firebaseUpdated = false
    }
  }

  send(res, 200, {
    ok: true,
    uid,
    blocked,
    firebaseUpdated,
    message: blocked ? 'Customer blocked and signed out everywhere.' : 'Customer unblocked and can sign in again.',
  })
}
