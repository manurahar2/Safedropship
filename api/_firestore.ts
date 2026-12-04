/**
 * Server-side Firestore writes without an SDK.
 *
 * The Amazon OAuth callback has to persist the connected store on the customer's
 * behalf, so the deployment mints a Google access token from a service-account
 * JSON (`FIREBASE_SERVICE_ACCOUNT`, raw JSON or base64) and PATCHes the document
 * through the Firestore REST API. No npm dependency, no key ever reaching a
 * browser, and nothing is written when the deployment has not configured it.
 */

import { createSign } from 'node:crypto'

type ServiceAccount = { client_email: string; private_key: string; project_id: string }

const b64url = (value: string | Buffer) =>
  Buffer.from(value)
    .toString('base64')
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')

function readServiceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim()
  if (!raw) return null
  try {
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
    const parsed = JSON.parse(json) as Partial<ServiceAccount>
    if (!parsed.client_email || !parsed.private_key || !parsed.project_id) return null
    return {
      client_email: parsed.client_email,
      private_key: parsed.private_key.replace(/\\n/g, '\n'),
      project_id: parsed.project_id,
    }
  } catch {
    return null
  }
}

export function firestoreAdminConfigured(): boolean {
  return readServiceAccount() !== null
}

let cachedToken: { token: string; expiresAt: number } | null = null

async function accessToken(): Promise<string | null> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token
  const account = readServiceAccount()
  if (!account) return null

  const issuedAt = Math.floor(Date.now() / 1000)
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claim = b64url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: issuedAt,
    exp: issuedAt + 3600,
  }))

  const signer = createSign('RSA-SHA256')
  signer.update(`${header}.${claim}`)
  signer.end()
  const signature = signer.sign(account.private_key)
  const assertion = `${header}.${claim}.${b64url(signature)}`

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  })
  if (!response.ok) return null

  const payload = (await response.json()) as { access_token?: string; expires_in?: number }
  if (!payload.access_token) return null
  cachedToken = {
    token: payload.access_token,
    expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000,
  }
  return cachedToken.token
}

/** Writes (merges) a document made of flat string fields. Returns false when unconfigured. */
export async function writeUserDocument(
  uid: string,
  subcollection: string,
  documentId: string,
  fields: Record<string, string>,
): Promise<boolean> {
  const account = readServiceAccount()
  if (!account || !/^[A-Za-z0-9_-]{6,128}$/.test(uid)) return false
  const token = await accessToken()
  if (!token) return false

  const body = {
    fields: Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [key, { stringValue: value }]),
    ),
  }
  const url = `https://firestore.googleapis.com/v1/projects/${account.project_id}/databases/(default)/documents/users/${uid}/${subcollection}/${documentId}`
  const response = await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return response.ok
}
