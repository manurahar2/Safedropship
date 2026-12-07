import { apiFetch, readApiError } from './apiClient'
import { getValidSession } from './authService'

/**
 * Client for the owner console. Every call is authorised server-side by the
 * verified ID token's email matching ADMIN_EMAIL; `VITE_ADMIN_EMAIL` is only a
 * hint that decides whether the /admin route renders or redirects.
 */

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

export type EmailLog = {
  id: string
  email: string
  name: string
  subject: string
  status: 'sent' | 'failed'
  error: string
  sentAt: string
}

export type EmailTemplate = { id: string; name: string; subject: string; html: string }

export const ADMIN_EMAIL_HINT = (import.meta.env.VITE_ADMIN_EMAIL as string | undefined)?.toLowerCase() ?? ''

/**
 * Synchronous owner check for the dashboard shell: the Admin Panel item and
 * the console behind it are shown only to the account named by
 * `VITE_ADMIN_EMAIL`, or — when no hint is built in — to a profile carrying the
 * `admin` role. The server re-checks every owner API call regardless.
 */
export function isOwnerAccount(email?: string | null, role?: string | null): boolean {
  const normalized = (email ?? '').trim().toLowerCase()
  if (!normalized) return false
  if (ADMIN_EMAIL_HINT) return normalized === ADMIN_EMAIL_HINT
  return (role ?? '').trim().toLowerCase() === 'admin'
}

/** Client-side gate for the /admin route only — the server enforces the real check. */
export async function isOwnerHint(): Promise<boolean> {
  const session = await getValidSession()
  const email = session?.user.email ?? ''
  if (!email) return false
  if (ADMIN_EMAIL_HINT) return isOwnerAccount(email)
  // Without a build-time hint, let the server decide (403 hides the console).
  return true
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(path, init)
  if (!response.ok) {
    const failure = await readApiError(response)
    throw new Error(failure.message)
  }
  return (await response.json()) as T
}

export function listCustomers() {
  return request<{ customers: AdminCustomer[] }>('/api/admin/customers')
}

export function toggleBlock(uid: string, blocked: boolean) {
  return request<{ blocked: boolean; message: string }>('/api/admin/toggle-block', {
    method: 'POST',
    body: JSON.stringify({ uid, blocked }),
  })
}

export function sendPasswordReset(email: string) {
  return request<{ message: string }>('/api/admin/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export function sendCampaign(input: {
  subject: string
  html: string
  recipients: { email: string; name?: string }[]
  templateName?: string
}) {
  return request<{ sent: number; failed: number; provider: string; results: { email: string; status: string; error?: string }[] }>(
    '/api/admin/send-email',
    { method: 'POST', body: JSON.stringify(input) },
  )
}

export function listEmailLogs() {
  return request<{ logs: EmailLog[]; summary: { total: number; sent: number; failed: number } }>('/api/admin/email-logs')
}

export function listTemplates() {
  return request<{ templates: EmailTemplate[] }>('/api/admin/templates')
}

export function saveTemplate(input: { id?: string; name: string; subject: string; html: string }) {
  return request<{ template: EmailTemplate }>('/api/admin/templates', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}
