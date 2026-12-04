import { getValidSession } from './authService'
import { connectionsRef, fetchUserField, patchUserProfile } from './firebase'
import { deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore'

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
  accountLabel: string
  accountPlaceholder: string
  tokenLabel: string
  tokenPlaceholder: string
  region?: string
  /** Store name used by the order pipeline, so live dashboard counts can match on it. */
  storefront?: string
  supplierHub?: string
  /** Brand colour + monogram for the connect cards. */
  color?: string
  initial?: string
  /** Extra credential field (Alibaba-family apps need an App Secret next to the key). */
  secretLabel?: string
  secretPlaceholder?: string
  docsUrl?: string
  /** What this supplier needs before its live API answers. */
  credentialHint?: string
}

export const APP_DEFINITIONS: AppDefinition[] = [
  {
    id: 'amazon-us', name: 'Amazon US', kind: 'store', tag: 'core', region: 'United States', storefront: 'Amazon US',
    desc: 'SP-API orders, FBA shipments and buy-box pricing for amazon.com',
    accountLabel: 'Seller Central email', accountPlaceholder: 'seller@yourstore.com',
    tokenLabel: 'SP-API Refresh Token', tokenPlaceholder: 'Atzr|...',
  },
  {
    id: 'amazon-uk', name: 'Amazon UK', kind: 'store', tag: 'core', region: 'United Kingdom', storefront: 'Amazon UK',
    desc: 'SP-API orders, VAT-ready invoices and UK buy-box tracking',
    accountLabel: 'Seller Central email', accountPlaceholder: 'seller@yourstore.co.uk',
    tokenLabel: 'SP-API Refresh Token', tokenPlaceholder: 'Atzr|...',
  },
  {
    id: 'amazon-in', name: 'Amazon IN', kind: 'store', tag: 'core', region: 'India', storefront: 'Amazon IN',
    desc: 'Amazon India orders, GST invoicing and local courier sync',
    accountLabel: 'Seller Central email', accountPlaceholder: 'seller@yourstore.in',
    tokenLabel: 'SP-API Refresh Token', tokenPlaceholder: 'Atzr|...',
  },
  {
    id: 'flipkart', name: 'Flipkart', kind: 'store', tag: 'core', region: 'India', storefront: 'Flipkart',
    desc: 'India catalog, price ladder and picklist sync',
    accountLabel: 'Flipkart seller email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'API Access Token', tokenPlaceholder: 'flipkart token',
  },
  {
    id: 'shopify', name: 'Shopify', kind: 'store', tag: 'core', region: 'Global', storefront: 'Shopify Store',
    desc: 'Product push, order pull and fulfilment webhooks',
    accountLabel: 'Shop domain', accountPlaceholder: 'yourstore.myshopify.com',
    tokenLabel: 'Admin API Access Token', tokenPlaceholder: 'shpat_...',
  },
  {
    id: 'etsy', name: 'Etsy', kind: 'store', tag: 'core', region: 'Global', storefront: 'Etsy',
    desc: 'Variations, shipping profiles and review alerts',
    accountLabel: 'Etsy shop email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'OAuth Access Token', tokenPlaceholder: 'etsy token',
  },
  {
    id: 'ebay-us', name: 'eBay US', kind: 'store', tag: 'core', region: 'United States', storefront: 'eBay US',
    desc: 'Listing sync, tracking upload and defect watch on ebay.com',
    accountLabel: 'eBay seller email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'OAuth Access Token', tokenPlaceholder: 'v^1.1#...',
  },
  {
    id: 'ebay-uk', name: 'eBay UK', kind: 'store', tag: 'core', region: 'United Kingdom', storefront: 'eBay UK',
    desc: 'Listing sync, tracking upload and defect watch on ebay.co.uk',
    accountLabel: 'eBay seller email', accountPlaceholder: 'you@company.co.uk',
    tokenLabel: 'OAuth Access Token', tokenPlaceholder: 'v^1.1#...',
  },
  {
    id: 'walmart', name: 'Walmart', kind: 'store', tag: 'core', region: 'United States', storefront: 'Walmart',
    desc: 'Walmart Marketplace orders, WFS shipments and price rules',
    accountLabel: 'Walmart seller email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'Consumer ID / Private Key', tokenPlaceholder: 'walmart key',
  },
  {
    id: 'woocommerce', name: 'WooCommerce', kind: 'store', tag: 'core', region: 'Global', storefront: 'WooCommerce',
    desc: 'WordPress store orders, stock sync and shipping zones',
    accountLabel: 'Store URL', accountPlaceholder: 'https://yourstore.com',
    tokenLabel: 'REST API Consumer Secret', tokenPlaceholder: 'cs_...',
  },
  {
    id: 'tiktok', name: 'TikTok Shop', kind: 'store', tag: 'beta', region: 'Global', storefront: 'TikTok Shop',
    desc: 'Live cart orders with 48h dispatch SLA',
    accountLabel: 'TikTok Shop email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'Access Token', tokenPlaceholder: 'tiktok token',
  },
  {
    id: 'cj', name: 'CJ Dropshipping', kind: 'supplier', tag: 'supplier',
    desc: 'Product catalog, live stock and tracking from CJ',
    accountLabel: 'CJ account email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'CJ API Key', tokenPlaceholder: 'CJ...',
    supplierHub: 'CJ Dropshipping', color: '#1E3A8A', initial: 'CJ',
    docsUrl: 'https://developers.cjdropshipping.com/',
    credentialHint: 'CJ API Key + the account email it belongs to',
  },
  {
    id: 'aliexpress', name: 'AliExpress', kind: 'supplier', tag: 'supplier',
    desc: 'Affiliate API product search, ePacket lanes and order sync',
    accountLabel: 'AliExpress account email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'App Key', tokenPlaceholder: 'app key',
    secretLabel: 'App Secret', secretPlaceholder: 'app secret',
    supplierHub: 'AliExpress', color: '#E53238', initial: 'AE',
    docsUrl: 'https://portals.aliexpress.com/',
    credentialHint: 'AliExpress Open Platform App Key + App Secret',
  },
  {
    id: 'alibaba', name: 'Alibaba', kind: 'supplier', tag: 'supplier',
    desc: 'Wholesale sourcing, MOQ tiers and supplier chat',
    accountLabel: 'Alibaba account email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'App Key', tokenPlaceholder: 'app key',
    secretLabel: 'App Secret', secretPlaceholder: 'app secret',
    supplierHub: 'Alibaba', color: '#FF6A00', initial: 'AB',
    docsUrl: 'https://open.alibaba.com/',
    credentialHint: 'Alibaba.com Open Platform App Key + App Secret',
  },
  {
    id: '1688', name: '1688', kind: 'supplier', tag: 'supplier',
    desc: 'Factory-direct China wholesale pricing with MOQ tiers',
    accountLabel: '1688 account email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'App Key', tokenPlaceholder: 'app key',
    secretLabel: 'App Secret', secretPlaceholder: 'app secret',
    supplierHub: '1688', color: '#FF6A00', initial: '16',
    docsUrl: 'https://open.1688.com/',
    credentialHint: '1688 Open Platform App Key + App Secret',
  },
  {
    id: 'dsers', name: 'DSers', kind: 'supplier', tag: 'supplier',
    desc: 'Migrate existing DSers mappings and AliExpress supplier links',
    accountLabel: 'DSers account email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'DSers API key', tokenPlaceholder: 'partner api key',
    supplierHub: 'DSers', color: '#2563EB', initial: 'DS',
    docsUrl: 'https://www.dsers.com/',
    credentialHint: 'DSers partner API key (or import mappings by URL)',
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
  account: string
  credentialHint: string
  connectedAt: string
  /** The credential itself, kept in the user's own Firestore document so supplier search works. */
  secret?: string
  /** Second half of an Alibaba-family App Key/App Secret pair. */
  appSecret?: string
  appSecretHint?: string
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
      credentialHint: item.credentialHint ?? '••••••••',
      connectedAt: item.connectedAt ?? new Date().toISOString(),
      secret: typeof item.secret === 'string' ? item.secret : undefined,
      appSecret: typeof item.appSecret === 'string' ? item.appSecret : undefined,
      appSecretHint: typeof item.appSecretHint === 'string' ? item.appSecretHint : undefined,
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
 * Connected stores, apps and suppliers live in their own Firestore collection,
 * one document per connection: `users/{uid}/connections/{appId}`. Anything saved
 * there before this collection existed (a `connectedApps` array on the profile)
 * is read as a fallback and migrated on the next save.
 */
async function fetchUserConnections(uid: string): Promise<AppConnection[] | null> {
  try {
    const snapshot = await getDocs(connectionsRef(uid))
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
    await Promise.all(
      connections.map(connection =>
        setDoc(doc(connectionsRef(uid), connection.appId), sanitize(connection), { merge: true }),
      ),
    )
  } catch {
    /* the fallback still renders */
  }
}

/** Firestore rejects undefined, so drop it before every write. */
function sanitize(connection: AppConnection): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    appId: connection.appId,
    name: connection.name,
    kind: connection.kind,
    account: connection.account,
    credentialHint: connection.credentialHint,
    connectedAt: connection.connectedAt,
  }
  if (connection.secret) clean.secret = connection.secret
  if (connection.appSecret) clean.appSecret = connection.appSecret
  if (connection.appSecretHint) clean.appSecretHint = connection.appSecretHint
  return clean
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

/** The signed-in account's connection for one app, with its credential. */
export async function getConnection(appId: AppId): Promise<AppConnection | null> {
  const connections = await getConnectedApps()
  return connections.find(item => item.appId === appId) ?? null
}

export async function saveConnection(input: {
  appId: AppId
  name: string
  kind: 'store' | 'supplier'
  account: string
  token: string
  secret?: string
}): Promise<AppConnection> {
  const session = await getValidSession()
  if (!session) throw new Error('Sign in to SafeDropship before connecting an app.')

  const connection: AppConnection = {
    appId: input.appId,
    name: input.name,
    kind: input.kind,
    account: input.account.trim(),
    credentialHint: input.token.length > 8 ? `••••${input.token.slice(-4)}` : '••••••••',
    connectedAt: new Date().toISOString(),
    secret: input.token.trim() || undefined,
    appSecret: input.secret?.trim() || undefined,
    appSecretHint: input.secret && input.secret.length > 8 ? `••••${input.secret.slice(-4)}` : undefined,
  }

  try {
    await setDoc(doc(connectionsRef(session.user.id), connection.appId), sanitize(connection), { merge: true })
  } catch {
    throw new Error('Firestore could not save the connection. Check your network and try again.')
  }

  const current = (await fetchUserConnections(session.user.id)) ?? readFallback(session.user.id)
  const next = [...current.filter(item => item.appId !== connection.appId), connection]
  writeFallback(session.user.id, next)
  await patchUserProfile(session.user.id, { connectedApps: next.map(item => ({ ...item, secret: undefined, appSecret: undefined })) })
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
    await deleteDoc(doc(connectionsRef(session.user.id), appId))
  } catch {
    /* fall through to the local mirror */
  }
  const next = current.filter(item => item.appId !== appId)
  writeFallback(session.user.id, next)
  await patchUserProfile(session.user.id, { connectedApps: next.map(item => ({ ...item, secret: undefined, appSecret: undefined })) })
  announceConnectionsChanged()
  return next
}

/** Credentials for the supplier search endpoint, keyed by supplier app id. */
export async function getSupplierCredentials(): Promise<Record<string, { key: string; secret: string; account: string }>> {
  const connections = await getConnectedApps()
  const credentials: Record<string, { key: string; secret: string; account: string }> = {}
  for (const connection of connections) {
    if (connection.kind !== 'supplier' || !connection.secret) continue
    credentials[connection.appId] = {
      key: connection.secret,
      secret: connection.appSecret ?? '',
      account: connection.account,
    }
  }
  return credentials
}

/** One supplier connection with its stored credentials, for the search page. */
export async function getSupplierConnection(appId: SupplierAppId): Promise<AppConnection | null> {
  const connections = await getConnectedApps()
  return connections.find(item => item.appId === appId) ?? null
}

/** Store names for the connected marketplace apps, used to scope live metrics. */
export function connectedStorefronts(connections: AppConnection[]) {
  return connections
    .filter(item => item.kind === 'store')
    .map(item => appDefinition(item.appId)?.storefront ?? item.name)
}
