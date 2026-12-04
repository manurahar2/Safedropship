/**
 * GET /api/admin/customers — owner only.
 *
 * Lists every registered account from `users/*` with the profile fields the admin
 * console shows. The caller's ID token is verified and its email must equal
 * ADMIN_EMAIL; a client-side role flag is never trusted.
 */

import { send, type ApiRequest, type ApiResponse } from '../_http'
import { requireAdmin } from '../_auth'
import { firestoreAdminConfigured, listDocuments } from '../_firestore'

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

const text = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : fallback

export default async function handler(req: ApiRequest, res: ApiResponse) {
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
  const customers: AdminCustomer[] = documents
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

  send(res, 200, { ok: true, customers, owner: admin.email })
}
