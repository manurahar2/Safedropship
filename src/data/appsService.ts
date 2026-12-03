import { getValidSession, supabasePublishableKey, supabaseUrl } from './authService'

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
    supplierHub: 'CJ Dropshipping',
  },
  {
    id: 'aliexpress', name: 'AliExpress', kind: 'supplier', tag: 'supplier',
    desc: 'Dropship catalog, ePacket lanes and order sync',
    accountLabel: 'AliExpress account email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'App Key / Access Token', tokenPlaceholder: 'app-key or token',
    supplierHub: 'AliExpress',
  },
  {
    id: 'alibaba', name: 'Alibaba', kind: 'supplier', tag: 'supplier',
    desc: 'Wholesale sourcing, MOQ tiers and supplier chat',
    accountLabel: 'Alibaba account email', accountPlaceholder: 'you@company.com',
    tokenLabel: 'Access Token', tokenPlaceholder: 'alibaba token',
    supplierHub: 'Alibaba',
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

function authHeaders(token: string) {
  return {
    apikey: supabasePublishableKey ?? '',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
}

async function fetchUserConnections(token: string): Promise<AppConnection[] | null> {
  if (!supabaseUrl || !supabasePublishableKey) return null
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: authHeaders(token) })
    if (!res.ok) return null
    const user = await res.json()
    return normalizeConnections(user?.user_metadata?.connected_apps)
  } catch {
    return null
  }
}

/** Connected apps are stored per user in Supabase (auth.users user_metadata). */
export async function getConnectedApps(): Promise<AppConnection[]> {
  const session = await getValidSession()
  if (!session) return []
  const remote = await fetchUserConnections(session.access_token)
  if (remote) {
    writeFallback(session.user.id, remote)
    return remote
  }
  return readFallback(session.user.id)
}

export async function saveConnection(input: {
  appId: AppId
  name: string
  kind: 'store' | 'supplier'
  account: string
  token: string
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
  }

  const current = (await fetchUserConnections(session.access_token)) ?? readFallback(session.user.id)
  const next = [...current.filter(item => item.appId !== connection.appId), connection]

  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'PUT',
    headers: authHeaders(session.access_token),
    body: JSON.stringify({ data: { connected_apps: next } }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.msg || body.message || body.error_description || 'Supabase could not save the connection.')
  }
  writeFallback(session.user.id, next)
  announceConnectionsChanged()
  return connection
}

export async function disconnectApp(appId: AppId): Promise<AppConnection[]> {
  const session = await getValidSession()
  if (!session) return []
  const current = (await fetchUserConnections(session.access_token)) ?? readFallback(session.user.id)
  const next = current.filter(item => item.appId !== appId)
  await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'PUT',
    headers: authHeaders(session.access_token),
    body: JSON.stringify({ data: { connected_apps: next } }),
  })
  writeFallback(session.user.id, next)
  announceConnectionsChanged()
  return next
}

/** Store names for the connected marketplace apps, used to scope live metrics. */
export function connectedStorefronts(connections: AppConnection[]) {
  return connections
    .filter(item => item.kind === 'store')
    .map(item => appDefinition(item.appId)?.storefront ?? item.name)
}
