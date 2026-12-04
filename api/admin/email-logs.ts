/**
 * GET /api/admin/email-logs — owner only. Newest first, plus a small summary.
 */

import { send, type ApiRequest, type ApiResponse } from '../_http'
import { requireAdmin } from '../_auth'
import { firestoreAdminConfigured, listDocuments } from '../_firestore'

const text = (value: unknown) => (typeof value === 'string' ? value : '')

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  if (!(await requireAdmin(req, res))) return
  if (!firestoreAdminConfigured()) {
    send(res, 503, { ok: false, error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured on this deployment.' })
    return
  }

  const logs = (await listDocuments('admin_email_logs', 300))
    .map(document => ({
      id: document.id,
      email: text(document.data.email),
      name: text(document.data.name),
      subject: text(document.data.subject),
      status: text(document.data.status) === 'failed' ? 'failed' : 'sent',
      error: text(document.data.error),
      sentAt: text(document.data.sentAt),
    }))
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))

  send(res, 200, {
    ok: true,
    logs,
    summary: {
      total: logs.length,
      sent: logs.filter(log => log.status === 'sent').length,
      failed: logs.filter(log => log.status === 'failed').length,
    },
  })
}
