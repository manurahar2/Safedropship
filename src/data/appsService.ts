import { getValidSession } from './authService'
import { apiFetch, readApiError } from './apiClient'
import { connectionsRef, fetchUserField, patchUserProfile } from './firebase'
import { getFirestoreClient } from './firestore'

export type AppId =
  | 'amazon-us'
  | 'amazon-uk'
  | 'amazon-in'
  | 'flipkart'
  | 'shopify'
  | 'etsy'
  | 'ebay-us'
  | 'ebay-uk'
  | 'walmart'
  | 'woocommerce'
  | 'tiktok'
  | 'cj'
  | 'aliexpress'
  | 'alibaba'
  | '1688'
  | 'dsers'

export type SupplierAppId = 'aliexpress' | '1688' | 'cj' | 'alibaba' | 'dsers'

export type AppDefinition = {
  id: AppId
  name: string
  kind: 'store' | 'supplier'
  desc: string
  tag: string
  region?: string
  /** Store name used by the order pipeline, so live dashboard counts can match on it. */
  storefront?: string
  supplierHub?: string
  /** Brand colour + monogram for the connect cards. */
  color?: string
  initial?: string
  /**
   * How the customer connects this app. `oauth` opens the provider's consent
   * screen in one click; `managed` means the supplier feed runs on SafeDropship's
   * own platform credentials and needs nothing from the customer at all.
   */
  auth: 'oauth' | 'managed'
}

export const APP_DEFINITIONS: AppDefinition[] = [
  {
    id: 'amazon-us', name: 'Amazon US', kind: 'store', tag: 'core', region: 'United States', storefront: 'Amazon US', auth: 'oauth',
    desc: 'SP-API orders, FBA shipments and buy-box pricing for amazon.com',
  },
  {
    id: 'amazon-uk', name: 'Amazon UK', kind: 'store', tag: 'core', region: 'United Kingdom', storefront: 'Amazon UK', auth: 'oauth',
    desc: 'SP-API orders, VAT-ready invoices and UK buy-box tracking',
  },
  {
    id: 'amazon-in', name: 'Amazon IN', kind: 'store', tag: 'core', region: 'India', storefront: 'Amazon IN', auth: 'oauth',
    desc: 'Amazon India orders, GST invoicing and local courier sync',
  },
  {
    id: 'flipkart', name: 'Flipkart', kind: 'store', tag: 'core', region: 'India', storefront: 'Flipkart', auth: 'managed',
    desc: 'India catalog, price ladder and picklist sync',
  },
  {
    id: 'shopify', name: 'Shopify', kind: 'store', tag: 'core', region: 'Global', storefront: 'Shopify Store', auth: 'oauth',
    desc: 'Product push, order pull and fulfilment webhooks',
  },
  {
    id: 'etsy', name: 'Etsy', kind: 'store', tag: 'core', region: 'Global', storefront: 'Etsy', auth: 'oauth',
    desc: 'Variations, shipping profiles and review alerts',
  },
  {
    id: 'ebay-us', name: 'eBay US', kind: 'store', tag: 'core', region: 'United States', storefront: 'eBay US', auth: 'oauth',
    desc: 'Listing sync, tracking upload and defect watch on ebay.com',
  },
  {
    id: 'ebay-uk', name: 'eBay UK', kind: 'store', tag: 'core', region: 'United Kingdom', storefront: 'eBay UK', auth: 'oauth',
    desc: 'Listing sync, tracking upload and defect watch on ebay.co.uk',
  },
  {
    id: 'walmart', name: 'Walmart', kind: 'store', tag: 'core', region: 'United States', storefront: 'Walmart', auth: 'oauth',
    desc: 'Walmart Marketplace orders, WFS shipments and price rules',
  },
  {
    id: 'woocommerce', name: 'WooCommerce', kind: 'store', tag: 'core', region: 'Global', storefront: 'WooCommerce', auth: 'managed',
    desc: 'WordPress store orders, stock sync and shipping zones',
  },
  {
    id: 'tiktok', name: 'TikTok Shop', kind: 'store', tag: 'beta', region: 'Global', storefront: 'TikTok Shop', auth: 'oauth',
    desc: 'Live cart orders with 48h dispatch SLA',
  },
  {
    id: 'cj', name: 'CJ Dropshipping', kind: 'supplier', tag: 'supplier', auth: 'managed',
    desc: 'Product catalog, live stock and tracking from CJ',
    supplierHub: 'CJ Dropshipping', color: '#1E3A8A', initial: 'CJ',
  },
  {
    id: 'aliexpress', name: 'AliExpress', kind: 'supplier', tag: 'supplier', auth: 'managed',
    desc: 'Affiliate API product search, ePacket lanes and order sync',
    supplierHub: 'AliExpress', color: '#E53238', initial: 'AE',
  },
  {
    id: 'alibaba', name: 'Alibaba', kind: 'supplier', tag: 'supplier', auth: 'managed',
    desc: 'Wholesale sourcing, MOQ tiers and supplier chat',
    supplierHub: 'Alibaba', color: '#FF6A00', initial: 'AB',
  },
  {
    id: '1688', name: '1688', kind: 'supplier', tag: 'supplier', auth: 'managed',
    desc: 'Factory-direct China wholesale pricing with MOQ tiers',
    supplierHub: '1688', color: '#FF6A00', initial: '16',
  },
  {
    id: 'dsers', name: 'DSers', kind: 'supplier', tag: 'supplier', auth: 'managed',
    desc: 'Migrate existing DSers mappings and AliExpress supplier links',
    supplierHub: 'DSers', color: '#2563EB', initial: 'DS',
  },
]

export const STORE_APPS = APP_DEFINITIONS.filter(app => app.kind === 'store')
export const SUPPLIER_APPS = APP_DEFINITIONS.filter(app => app.kind === 'supplier')

/** Connections saved before stores were split by region. */
const LEGACY_APP_IDS: Record<string, AppId> = {
  amazon: 'amazon-us',
  ebay: 'ebay-us',
}

export function appDefinition(id: AppId) {
  return APP_DEFINITIONS.find(app => app.id === id)
}

export function normalizeAppId(id: string): AppId | null {
  if (APP_DEFINITIONS.some(app => app.id === id)) return id as AppId
  return LEGACY_APP_IDS[id] ?? null
}

export type AppConnection = {
  appId: AppId
  name: string
  kind: 'store' | 'supplier'
  /** Seller id, shop domain or account label — never a token or a key. */
  account: string
  /** `oauth` for provider consent flows, `managed` for platform-run feeds. */
  method: 'oauth' | 'managed'
  connectedAt: string
}

const fallbackKey = (userId: string) => `safedropship.connectedApps.${userId}`

/** Fired whenever a connection is saved or removed, so live dashboard counts refresh. */
export const CONNECTIONS_CHANGED_EVENT = 'safedropship:connections-changed'

function announceConnectionsChanged() {
  try {
    window.dispatchEvent(new Event(CONNECTIONS_CHANGED_EVENT))
  } catch {
    /* ignore */
  }
}

function normalizeConnections(items: unknown): AppConnection[] {
  if (!Array.isArray(items)) return []
  const byApp = new Map<AppId, AppConnection>()
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Partial<AppConnection>
    const appId = typeof item.appId === 'string' ? normalizeAppId(item.appId) : null
    if (!appId) continue
    const def = appDefinition(appId)
    byApp.set(appId, {
      appId,
      name: def?.name ?? item.name ?? appId,
      kind: def?.kind ?? item.kind ?? 'store',
      account: item.account ?? '',
      method: item.method === 'managed' ? 'managed' : 'oauth',
      connectedAt: item.connectedAt ?? new Date().toISOString(),
    })
  }
  return [...byApp.values()]
}

function readFallback(userId: string): AppConnection[] {
  try {
    const raw = window.localStorage.getItem(fallbackKey(userId))
    return raw ? normalizeConnections(JSON.parse(raw)) : []
  } catch {
    return []
  }
}

function writeFallback(userId: string, connections: AppConnection[]) {
  try {
    window.localStorage.setItem(fallbackKey(userId), JSON.stringify(connections))
  } catch {
    /* ignore */
  }
}

/**
 * Connected stores live in their own Firestore collection, one document per
 * connection: `users/{uid}/connections/{appId}`. Supplier feeds are platform-run,
 * so suppliers are not written here anymore.
 */
async function fetchUserConnections(uid: string): Promise<AppConnection[] | null> {
  try {
    const { fs } = await getFirestoreClient()
    const snapshot = await fs.getDocs(await connectionsRef(uid))
    if (snapshot.empty) {
      const legacy = await fetchUserField<unknown>(uid, 'connectedApps')
      const normalized = normalizeConnections(legacy ?? [])
      if (normalized.length) await migrateLegacy(uid, normalized)
      return normalized
    }
    return normalizeConnections(snapshot.docs.map(entry => ({ appId: entry.id, ...entry.data() })))
  } catch {
    return null
  }
}

async function migrateLegacy(uid: string, connections: AppConnection[]) {
  try {
    const { fs } = await getFirestoreClient()
    const reference = await connectionsRef(uid)
    await Promise.all(
      connections.map(connection =>
        fs.setDoc(fs.doc(reference, connection.appId), sanitize(connection), { merge: true }),
      ),
    )
  } catch {
    /* the fallback still renders */
  }
}

/** Firestore rejects undefined, so drop it before every write. */
function sanitize(connection: AppConnection): Record<string, unknown> {
  return {
    appId: connection.appId,
    name: connection.name,
    kind: connection.kind,
    account: connection.account,
    method: connection.method,
    connectedAt: connection.connectedAt,
  }
}

/** Cancels any promised-secret race: the returned list is the saved state. */
export async function getConnectedApps(): Promise<AppConnection[]> {
  const session = await getValidSession()
  if (!session) return []
  const remote = await fetchUserConnections(session.user.id)
  if (remote) {
    writeFallback(session.user.id, remote)
    return remote
  }
  return readFallback(session.user.id)
}

/** The signed-in account's connection for one app. */
export async function getConnection(appId: AppId): Promise<AppConnection | null> {
  const connections = await getConnectedApps()
  return connections.find(item => item.appId === appId) ?? null
}

export async function saveConnection(input: {
  appId: AppId
  name: string
  kind: 'store' | 'supplier'
  account: string
  method?: 'oauth' | 'managed'
}): Promise<AppConnection> {
  const session = await getValidSession()
  if (!session) throw new Error('Sign in to SafeDropship before connecting an app.')

  const connection: AppConnection = {
    appId: input.appId,
    name: input.name,
    kind: input.kind,
    account: input.account.trim(),
    method: input.method ?? 'oauth',
    connectedAt: new Date().toISOString(),
  }

  try {
    const { fs } = await getFirestoreClient()
    await fs.setDoc(fs.doc(await connectionsRef(session.user.id), connection.appId), sanitize(connection), { merge: true })
  } catch {
    throw new Error('Firestore could not save the connection. Check your network and try again.')
  }

  const current = (await fetchUserConnections(session.user.id)) ?? readFallback(session.user.id)
  const next = [...current.filter(item => item.appId !== connection.appId), connection]
  writeFallback(session.user.id, next)
  await patchUserProfile(session.user.id, { connectedApps: next })
  announceConnectionsChanged()
  return connection
}

export async function disconnectApp(appId: AppId): Promise<AppConnection[]> {
  const session = await getValidSession()
  if (!session) return []
  // Read first: an empty collection falls back to the legacy profile array, which
  // would otherwise resurrect the connection we are about to delete.
  const current = (await fetchUserConnections(session.user.id)) ?? readFallback(session.user.id)
  try {
    const { fs } = await getFirestoreClient()
    await fs.deleteDoc(fs.doc(await connectionsRef(session.user.id), appId))
  } catch {
    /* fall through to the local mirror */
  }
  const next = current.filter(item => item.appId !== appId)
  writeFallback(session.user.id, next)
  await patchUserProfile(session.user.id, { connectedApps: next })
  announceConnectionsChanged()
  return next
}

/**
 * One-click Amazon connection. The authenticated server route exchanges this
 * deployment's Amazon refresh token for an LWA access token, which proves the
 * credentials, and the connection is saved for this account. This app is a
 * Private Developer app, so there is no consent page and no redirect.
 */
export async function connectAmazonStore(marketplace = 'us'): Promise<AppConnection> {
  const session = await getValidSession()
  if (!session) throw new Error('Log in first — the Amazon connection is tied to your account.')
  const response = await apiFetch('/api/amazon/connect', {
    method: 'POST',
    body: JSON.stringify({ marketplace }),
  })
  if (!response.ok) {
    const failure = await readApiError(response)
    throw new Error(failure.message)
  }
  const payload = (await response.json()) as { ok?: boolean; store?: string; sellerId?: string }
  if (payload.ok !== true) throw new Error('Amazon did not accept the stored token.')
  return saveConnection({
    appId: 'amazon-us',
    name: payload.store || 'Amazon US',
    kind: 'store',
    account: payload.sellerId || 'Amazon seller',
    method: 'managed',
  })
}

/** Store names for the connected marketplace apps, used to scope live metrics. */
export function connectedStorefronts(connections: AppConnection[]) {
  return connections
    .filter(item => item.kind === 'store')
    .map(item => appDefinition(item.appId)?.storefront ?? item.name)
}
