/**
 * Shared Shopify helpers for the serverless routes.
 *
 * The Shopify app's client id + secret exist only in this deployment's
 * environment. The browser never sees them: it asks /api/shopify/connect for the
 * consent URL, and the callback exchanges the code here, on the server, writing
 * the shop's offline access token straight to Firestore.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'
import { fetchWithTimeout } from './_http.js'
import { getDocument, listDocuments, setDocument } from './_firestore.js'

export const shopifyKey = () => process.env.SHOPIFY_API_KEY?.trim() ?? ''
export const shopifySecret = () => process.env.SHOPIFY_API_SECRET?.trim() ?? ''
export const shopifyScopes = () =>
  process.env.SHOPIFY_SCOPES?.trim() || 'write_products,read_products'
export const shopifyVersion = () =>
  process.env.SHOPIFY_API_VERSION?.trim() || '2025-01'

/** `my-store` or `https://my-store.myshopify.com/admin` → `my-store.myshopify.com`. */
export function normalizeShop(raw: unknown): string {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/\.myshopify\.com$/, '')
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(value)) return ''
  return `${value}.myshopify.com`
}

/** Firestore-safe document id for a shop, e.g. `shopify-my-store`. */
export function shopDocumentId(shop: string): string {
  return `shopify-${shop.replace(/\.myshopify\.com$/, '')}`
}

/* ------------------------------------------------------------- OAuth state */

type ShopState = { uid: string; origin: string; shop: string; issuedAt: number }

const stateSecret = () =>
  process.env.SHOPIFY_STATE_SECRET?.trim() || shopifySecret() || 'safedropship-shopify-state'

const b64 = (value: string | Buffer) =>
  Buffer.from(value)
    .toString('base64')
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')

const unb64 = (value: string) =>
  Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')

export function signShopState(input: { uid: string; origin: string; shop: string }): string {
  const body = b64(JSON.stringify({ ...input, issuedAt: Date.now() } satisfies ShopState))
  const mac = b64(createHmac('sha256', stateSecret()).update(body).digest())
  return `${body}.${mac}`
}

export function verifyShopState(raw: unknown): ShopState | null {
  if (typeof raw !== 'string' || !raw.includes('.')) return null
  const [body, mac] = raw.split('.')
  if (!body || !mac) return null
  const expected = Buffer.from(b64(createHmac('sha256', stateSecret()).update(body).digest()))
  const given = Buffer.from(mac)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const parsed = JSON.parse(unb64(body)) as ShopState
    if (!parsed?.uid || !parsed?.origin || !parsed?.shop) return null
    if (!Number.isFinite(parsed.issuedAt) || Date.now() - parsed.issuedAt > 15 * 60_000) return null
    if (!/^https?:\/\/[^/]+$/.test(parsed.origin)) return null
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(parsed.shop)) return null
    return parsed
  } catch {
    return null
  }
}

/* --------------------------------------------------------------- Admin API */

export type ShopifyGraphqlResult<T> = {
  ok: boolean
  data?: T
  errors?: { message: string }[]
  status: number
}

export async function shopifyGraphql<T>(
  shop: string,
  token: string,
  query: string,
  variables: Record<string, unknown>,
): Promise<ShopifyGraphqlResult<T>> {
  const response = await fetchWithTimeout(
    `https://${shop}/admin/api/${shopifyVersion()}/graphql.json`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': token,
      },
      body: JSON.stringify({ query, variables }),
    },
    12000,
  )
  const payload = (await response.json().catch(() => null)) as
    | { data?: T; errors?: { message: string }[] }
    | null
  return {
    ok: response.ok && Boolean(payload?.data),
    data: payload?.data,
    errors: payload?.errors,
    status: response.status,
  }
}

/* ------------------------------------------------------- stored tokens */

export type ShopConnection = {
  shop: string
  name: string
  scope: string
  connectedAt: string
  token: string
}

const validUid = (uid: string) => /^[A-Za-z0-9_-]{6,128}$/.test(uid)

const connectionPath = (uid: string, shop: string) =>
  `users/${uid}/connections/${shopDocumentId(shop)}`

/** The seller's stored token for this shop, or null when it was never authorized. */
export async function readShopConnection(uid: string, shop: string): Promise<ShopConnection | null> {
  if (!validUid(uid)) return null
  const data = await getDocument(connectionPath(uid, shop))
  const token = typeof data?.token === 'string' ? data.token : ''
  if (!token) return null
  return {
    shop,
    name: String(data?.name ?? shop),
    scope: String(data?.scope ?? ''),
    connectedAt: String(data?.connectedAt ?? ''),
    token,
  }
}

/** Every authorized shop for this account. Tokens never leave the server. */
export async function shopConnections(uid: string): Promise<Omit<ShopConnection, 'token'>[]> {
  if (!validUid(uid)) return []
  const documents = await listDocuments(`users/${uid}/connections`, 50)
  return documents
    .filter(document => document.data.appId === 'shopify' && typeof document.data.token === 'string' && document.data.token)
    .map(document => ({
      shop: String(document.data.shop ?? document.data.account ?? ''),
      name: String(document.data.name ?? ''),
      scope: String(document.data.scope ?? ''),
      connectedAt: String(document.data.connectedAt ?? ''),
    }))
    .filter(entry => entry.shop.endsWith('.myshopify.com'))
}

/** Clears the stored token so a later push cannot reuse it. */
export async function forgetShopConnection(uid: string, shop: string): Promise<boolean> {
  if (!validUid(uid)) return false
  return setDocument(connectionPath(uid, shop), {
    token: '',
    scope: '',
    disconnectedAt: new Date().toISOString(),
  })
}
