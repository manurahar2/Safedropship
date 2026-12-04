/**
 * GET  /api/admin/templates — list saved templates.
 * POST /api/admin/templates — save { id?, name, subject, html }.
 *
 * Templates live in the locked `admin_email_templates` collection, which the
 * Firestore rules keep unreadable to every browser; only this verified-owner API
 * can touch them.
 */

import { send, readBody, type ApiRequest, type ApiResponse } from '../_http'
import { requireAdmin } from '../_auth'
import { firestoreAdminConfigured, listDocuments, setDocument } from '../_firestore'

const text = (value: unknown) => (typeof value === 'string' ? value : '')

const slug = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'template'

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use GET or POST.' })
    return
  }
  if (!(await requireAdmin(req, res))) return
  if (!firestoreAdminConfigured()) {
    send(res, 503, { ok: false, error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured on this deployment.' })
    return
  }

  if (req.method === 'GET') {
    const templates = (await listDocuments('admin_email_templates', 100)).map(document => ({
      id: document.id,
      name: text(document.data.name) || document.id,
      subject: text(document.data.subject),
      html: text(document.data.html),
      updatedAt: text(document.data.updatedAt),
    }))
    send(res, 200, { ok: true, templates })
    return
  }

  const body = readBody<{ id?: string; name?: string; subject?: string; html?: string }>(req) ?? {}
  const name = String(body.name ?? '').trim()
  const subject = String(body.subject ?? '').trim()
  const html = String(body.html ?? '').trim()
  if (!name || !subject || !html) {
    send(res, 400, { ok: false, error: 'Template name, subject and body are required.' })
    return
  }

  const id = String(body.id ?? '').trim() || `${slug(name)}-${Date.now().toString(36)}`
  const saved = await setDocument(`admin_email_templates/${id}`, {
    name,
    subject,
    html,
    updatedAt: new Date().toISOString(),
  })
  if (!saved) {
    send(res, 503, { ok: false, error: 'The template could not be saved.' })
    return
  }
  send(res, 200, { ok: true, template: { id, name, subject, html } })
}
