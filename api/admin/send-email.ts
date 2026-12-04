/**
 * POST /api/admin/send-email — owner only.
 *
 * Body: { subject, html, recipients: [{ email, name? }], templateName? }
 *
 * Sends through Resend when RESEND_API_KEY is set, otherwise through SMTP
 * (SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM). Cold lists are sent
 * in small batches with a pause between them to protect domain reputation, and
 * every recipient is written to `admin_email_logs` with its own status.
 */

import { send, readBody, type ApiRequest, type ApiResponse } from '../_http'
import { requireAdmin } from '../_auth'
import { createDocument } from '../_firestore'

type Recipient = { email?: string; name?: string }
type Body = { subject?: string; html?: string; recipients?: Recipient[]; templateName?: string }

const env = (name: string) => process.env[name]?.trim() || ''
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const BATCH_SIZE = 10
const BATCH_DELAY_MS = 1200
const MAX_RECIPIENTS = 500

const personalise = (text: string, recipient: { email: string; name: string }) =>
  text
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
    const module = await import('nodemailer')
    const nodemailer = (module.default ?? module) as {
      createTransport: (options: Record<string, unknown>) => Transport
    }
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

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const admin = await requireAdmin(req, res)
  if (!admin) return

  const body = readBody<Body>(req) ?? {}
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
