/**
 * Owner-only admin API — one serverless function for every /api/admin/* route.
 *
 * Vercel's Hobby plan allows 12 functions per deployment, so the six owner routes
 * share this file and `vercel.json` maps /api/admin/<route> onto
 * /api/admin?route=<route>. Every route keeps its own method check and the same
 * verified-owner gate (`requireAdmin`) it had when it was its own function.
 */

import { readBody, routeParam, send, type ApiRequest, type ApiResponse } from './_http.js'
import { isAdminEmail, requireAdmin } from './_auth.js'
import {
  createDocument, firestoreAdminConfigured, getDocument, identityToken,
  listDocuments, projectId, setDocument,
} from './_firestore.js'

const text = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : fallback

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export type AdminCustomer = {
  uid: string
  name: string
  email: string
  phone: string
  provider: string
  createdAt: string
  lastLoginAt: string
  plan: string
  paymentStatus: string
  amazonConnected: boolean
  isBlocked: boolean
  role: string
}

/** GET /api/admin/customers — owner only. */
async function customers(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  const admin = await requireAdmin(req, res)
  if (!admin) return

  if (!firestoreAdminConfigured()) {
    send(res, 503, { ok: false, error: 'FIREBASE_SERVICE_ACCOUNT_JSON is not configured on this deployment.' })
    return
  }

  const documents = await listDocuments('users', 300)
  const rows: AdminCustomer[] = documents
    .map(document => ({
      uid: document.id,
      name: text(document.data.displayName || document.data.name, 'Unnamed seller'),
      email: text(document.data.email).toLowerCase(),
      phone: text(document.data.phoneNumber || document.data.phone),
      provider: text(document.data.authProvider, 'password'),
      createdAt: text(document.data.createdAt),
      lastLoginAt: text(document.data.lastLoginAt || document.data.updatedAt),
      plan: text(document.data.plan, 'free'),
      paymentStatus: text(document.data.paymentStatus, 'none'),
      amazonConnected:
        document.data.amazonConnected === true
        || Array.isArray(document.data.connectedApps)
          && document.data.connectedApps.some(app => text((app as Record<string, unknown>)?.appId).startsWith('amazon')),
      isBlocked: document.data.isBlocked === true,
      role: text(document.data.role, 'seller'),
    }))
    .filter(customer => customer.email || customer.phone)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))

  send(res, 200, { ok: true, customers: rows, owner: admin.email })
}

/** GET /api/admin/email-logs — owner only. Newest first, plus a small summary. */
async function emailLogs(req: ApiRequest, res: ApiResponse) {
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

/**
 * POST /api/admin/reset-password — { email }
 *
 * Generates a Firebase password-reset link server-side with the service account
 * and asks Identity Platform to email it. This is the safe equivalent of an admin
 * "show password" button: the owner can restore access without any password ever
 * being stored or readable.
 */
async function resetPassword(req: ApiRequest, res: ApiResponse) {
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

type Recipient = { email?: string; name?: string }
type SendEmailBody = { subject?: string; html?: string; recipients?: Recipient[]; templateName?: string }

const env = (name: string) => process.env[name]?.trim() || ''

const BATCH_SIZE = 10
const BATCH_DELAY_MS = 1200
const MAX_RECIPIENTS = 500

const personalise = (body: string, recipient: { email: string; name: string }) =>
  body
    .replace(/\{\{\s*name\s*\}\}/gi, recipient.name || recipient.email.split('@')[0])
    .replace(/\{\{\s*email\s*\}\}/gi, recipient.email)

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

async function sendWithResend(to: { email: string; name: string }, subject: string, html: string) {
  const from = env('RESEND_FROM') || env('SMTP_FROM') || 'SafeDropship <onboarding@resend.dev>'
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env('RESEND_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to.name ? `${to.name} <${to.email}>` : to.email],
      subject,
      html,
    }),
  })
  if (!response.ok) {
    const detail = (await response.json().catch(() => null)) as { message?: string } | null
    throw new Error(detail?.message || `Resend responded ${response.status}`)
  }
}

type Transport = {
  sendMail: (options: Record<string, unknown>) => Promise<unknown>
}

let smtpTransport: Transport | null = null

async function getSmtpTransport(): Promise<Transport | null> {
  if (smtpTransport) return smtpTransport
  if (!env('SMTP_HOST')) return null
  const port = Number(env('SMTP_PORT') || 587)
  try {
    // Imported through a variable so nodemailer stays an optional runtime add-on:
    // it is only needed when SMTP_HOST is set, and the build must not require it.
    const moduleName = 'nodemailer'
    const loaded = (await import(moduleName)) as {
      default?: { createTransport?: (options: Record<string, unknown>) => Transport }
      createTransport?: (options: Record<string, unknown>) => Transport
    }
    const nodemailer = loaded.default ?? loaded
    if (!nodemailer.createTransport) return null
    smtpTransport = nodemailer.createTransport({
      host: env('SMTP_HOST'),
      port,
      secure: port === 465,
      auth: env('SMTP_USER')
        ? { user: env('SMTP_USER'), pass: env('SMTP_PASS') }
        : undefined,
    })
    return smtpTransport
  } catch {
    return null
  }
}

async function sendWithSmtp(transport: Transport, to: { email: string; name: string }, subject: string, html: string) {
  await transport.sendMail({
    from: env('SMTP_FROM') || env('SMTP_USER') || 'SafeDropship <no-reply@safedropship.local>',
    to: to.name ? `${to.name} <${to.email}>` : to.email,
    subject,
    html,
  })
}

/** POST /api/admin/send-email — owner only, small batches, per-recipient log. */
async function sendEmail(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const admin = await requireAdmin(req, res)
  if (!admin) return

  const body = readBody<SendEmailBody>(req) ?? {}
  const subject = String(body.subject ?? '').trim()
  const html = String(body.html ?? '').trim()
  if (!subject || !html) {
    send(res, 400, { ok: false, error: 'A subject and a body are required.' })
    return
  }

  const seen = new Set<string>()
  const recipients = (body.recipients ?? [])
    .map(item => ({
      email: String(item.email ?? '').trim().toLowerCase(),
      name: String(item.name ?? '').trim(),
    }))
    .filter(item => {
      if (!EMAIL_RE.test(item.email) || seen.has(item.email)) return false
      seen.add(item.email)
      return true
    })
    .slice(0, MAX_RECIPIENTS)

  if (!recipients.length) {
    send(res, 400, { ok: false, error: 'Add at least one valid recipient.' })
    return
  }

  const transport = await getSmtpTransport()
  const useResend = Boolean(env('RESEND_API_KEY'))
  if (!useResend && !transport) {
    send(res, 503, {
      ok: false,
      error: 'No mail provider configured. Set RESEND_API_KEY or SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS/SMTP_FROM.',
    })
    return
  }

  const results: { email: string; status: 'sent' | 'failed'; error?: string }[] = []

  for (let index = 0; index < recipients.length; index += BATCH_SIZE) {
    const batch = recipients.slice(index, index + BATCH_SIZE)
    for (const recipient of batch) {
      try {
        if (useResend) await sendWithResend(recipient, subject, personalise(html, recipient))
        else if (transport) await sendWithSmtp(transport, recipient, subject, personalise(html, recipient))
        results.push({ email: recipient.email, status: 'sent' })
        await createDocument('admin_email_logs', {
          email: recipient.email,
          name: recipient.name,
          subject,
          templateName: String(body.templateName ?? ''),
          status: 'sent',
          error: '',
          sentAt: new Date().toISOString(),
          sentBy: admin.email,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'send failed'
        results.push({ email: recipient.email, status: 'failed', error: message })
        await createDocument('admin_email_logs', {
          email: recipient.email,
          name: recipient.name,
          subject,
          templateName: String(body.templateName ?? ''),
          status: 'failed',
          error: message,
          sentAt: new Date().toISOString(),
          sentBy: admin.email,
        })
      }
    }
    if (index + BATCH_SIZE < recipients.length) await sleep(BATCH_DELAY_MS)
  }

  const sent = results.filter(result => result.status === 'sent').length
  send(res, 200, {
    ok: true,
    sent,
    failed: results.length - sent,
    provider: useResend ? 'resend' : 'smtp',
    results,
  })
}

const slug = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'template'

/** GET/POST /api/admin/templates — list or save an email template. */
async function templates(req: ApiRequest, res: ApiResponse) {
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
    const saved = (await listDocuments('admin_email_templates', 100)).map(document => ({
      id: document.id,
      name: text(document.data.name) || document.id,
      subject: text(document.data.subject),
      html: text(document.data.html),
      updatedAt: text(document.data.updatedAt),
    }))
    send(res, 200, { ok: true, templates: saved })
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
  const stored = await setDocument(`admin_email_templates/${id}`, {
    name,
    subject,
    html,
    updatedAt: new Date().toISOString(),
  })
  if (!stored) {
    send(res, 503, { ok: false, error: 'The template could not be saved.' })
    return
  }
  send(res, 200, { ok: true, template: { id, name, subject, html } })
}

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
async function toggleBlock(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const admin = await requireAdmin(req, res)
  if (!admin) return

  const body = readBody<{ uid?: string; blocked?: boolean }>(req) ?? {}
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
      const response = await fetch(
        `https://identitytoolkit.googleapis.com/v1/projects/${projectId()}/accounts:update`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            localId: uid,
            disableUser: blocked,
            validSince: String(Math.floor(Date.now() / 1000)),
          }),
        },
      )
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

const ROUTES: Record<string, (req: ApiRequest, res: ApiResponse) => Promise<void>> = {
  customers,
  'email-logs': emailLogs,
  'reset-password': resetPassword,
  'send-email': sendEmail,
  templates,
  'toggle-block': toggleBlock,
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  const route = ROUTES[routeParam(req)]
  if (!route) {
    send(res, 404, { ok: false, error: 'Unknown admin route.' })
    return
  }
  await route(req, res)
}
