/**
 * Server-side supplier app registry shared by the OAuth start/callback routes and
 * the sourcing search.
 *
 * Each entry knows its official sign-in page and which environment variables hold
 * the deployment's OAuth client. A supplier without keys still works through the
 * guided bridge: the customer signs in on the supplier's own site and confirms,
 * so no API key is ever requested from the customer.
 */

import { createHmac } from 'node:crypto'

export type SupplierAuthMode = 'oauth' | 'guided'

export type SupplierApp = {
  id: string
  name: string
  loginUrl: string
  authorizeUrl: string
  tokenUrl: string
  clientIdVars: string[]
  clientSecretVars: string[]
  scope: string
  /** Sourcing adapter that answers keyword searches for this app. */
  feed?: 'aliexpress' | '1688' | 'alibaba' | 'cj' | 'dsers'
}

export const SUPPLIER_APPS: SupplierApp[] = [
  {
    id: 'aliexpress', name: 'AliExpress', feed: 'aliexpress',
    loginUrl: 'https://login.aliexpress.com/',
    authorizeUrl: 'https://api-sg.aliexpress.com/oauth/authorize',
    tokenUrl: 'https://api-sg.aliexpress.com/oauth/token',
    clientIdVars: ['ALIEXPRESS_OAUTH_CLIENT_ID', 'ALIEXPRESS_APP_KEY'],
    clientSecretVars: ['ALIEXPRESS_OAUTH_CLIENT_SECRET', 'ALIEXPRESS_APP_SECRET'],
    scope: 'read write',
  },
  {
    id: '1688', name: '1688', feed: '1688',
    loginUrl: 'https://login.1688.com/member/signin.htm',
    authorizeUrl: 'https://auth.1688.com/oauth/authorize',
    tokenUrl: 'https://auth.1688.com/oauth/token',
    clientIdVars: ['ALIBABA_1688_OAUTH_CLIENT_ID', 'ALIBABA_1688_APP_KEY'],
    clientSecretVars: ['ALIBABA_1688_OAUTH_CLIENT_SECRET', 'ALIBABA_1688_APP_SECRET'],
    scope: 'read',
  },
  {
    id: 'alibaba', name: 'Alibaba', feed: 'alibaba',
    loginUrl: 'https://login.alibaba.com/',
    authorizeUrl: 'https://openapi.alibaba.com/oauth/authorize',
    tokenUrl: 'https://openapi.alibaba.com/oauth/token',
    clientIdVars: ['ALIBABA_OAUTH_CLIENT_ID', 'ALIBABA_APP_KEY'],
    clientSecretVars: ['ALIBABA_OAUTH_CLIENT_SECRET', 'ALIBABA_APP_SECRET'],
    scope: 'read',
  },
  {
    id: 'cj', name: 'CJ Dropshipping', feed: 'cj',
    loginUrl: 'https://www.cjdropshipping.com/',
    authorizeUrl: 'https://developers.cjdropshipping.com/oauth/authorize',
    tokenUrl: 'https://developers.cjdropshipping.com/oauth/token',
    clientIdVars: ['CJ_OAUTH_CLIENT_ID'],
    clientSecretVars: ['CJ_OAUTH_CLIENT_SECRET'],
    scope: 'product order',
  },
  {
    id: 'dhgate', name: 'DHgate',
    loginUrl: 'https://www.dhgate.com/wholesale/',
    authorizeUrl: 'https://openapi.dhgate.com/oauth/authorize',
    tokenUrl: 'https://openapi.dhgate.com/oauth/token',
    clientIdVars: ['DHGATE_OAUTH_CLIENT_ID'],
    clientSecretVars: ['DHGATE_OAUTH_CLIENT_SECRET'],
    scope: 'read',
  },
  {
    id: 'eprolo', name: 'EPROLO',
    loginUrl: 'https://www.eprolo.com/',
    authorizeUrl: 'https://api.eprolo.com/oauth/authorize',
    tokenUrl: 'https://api.eprolo.com/oauth/token',
    clientIdVars: ['EPROLO_OAUTH_CLIENT_ID'],
    clientSecretVars: ['EPROLO_OAUTH_CLIENT_SECRET'],
    scope: 'read',
  },
  {
    id: 'dsers', name: 'DSers', feed: 'dsers',
    loginUrl: 'https://www.dsers.com/',
    authorizeUrl: 'https://api.dsers.com/oauth/authorize',
    tokenUrl: 'https://api.dsers.com/oauth/token',
    clientIdVars: ['DSERS_OAUTH_CLIENT_ID'],
    clientSecretVars: ['DSERS_OAUTH_CLIENT_SECRET'],
    scope: 'read',
  },
]

/** Suppliers without a public OAuth API: guided login page plus any feed alias. */
export const GUIDED_APPS: { id: string; name: string; loginUrl: string; feed?: SupplierApp['feed'] }[] = [
  { id: 'taobao', name: 'Taobao', loginUrl: 'https://login.taobao.com/', feed: '1688' },
  { id: 'tmall', name: 'Tmall', loginUrl: 'https://login.tmall.com/', feed: '1688' },
  { id: 'temu', name: 'Temu', loginUrl: 'https://www.temu.com/login.html' },
  { id: 'pinduoduo', name: 'Pinduoduo', loginUrl: 'https://mobile.yangkeduo.com/login.html' },
  { id: 'banggood', name: 'Banggood', loginUrl: 'https://www.banggood.com/login.html' },
  { id: 'made-in-china', name: 'Made-in-China', loginUrl: 'https://login.made-in-china.com/' },
  { id: 'yiwugo', name: 'Yiwugo', loginUrl: 'https://www.yiwugo.com/' },
  { id: 'global-sources', name: 'Global Sources', loginUrl: 'https://www.globalsources.com/' },
  { id: 'chinabrands', name: 'Chinabrands', loginUrl: 'https://www.chinabrands.com/', feed: '1688' },
  { id: 'wiio', name: 'Wiio', loginUrl: 'https://www.wiio.com/' },
  { id: 'hypersku', name: 'HyperSKU', loginUrl: 'https://www.hypersku.com/' },
  { id: 'sourcinbox', name: 'SourcinBox', loginUrl: 'https://www.sourcinbox.com/' },
  { id: 'zendrop', name: 'Zendrop', loginUrl: 'https://app.zendrop.com/' },
  { id: 'yakkyofy', name: 'Yakkyofy', loginUrl: 'https://app.yakkyofy.com/' },
  { id: 'autods', name: 'AutoDS', loginUrl: 'https://app.autods.com/' },
]

/** Name, sign-in page and sourcing feed for every marketplace app id. */
export function appMeta(id: string): { id: string; name: string; loginUrl: string; feed?: SupplierApp['feed'] } | null {
  const oauthApp = supplierApp(id)
  if (oauthApp) {
    return { id, name: oauthApp.name, loginUrl: oauthApp.loginUrl, feed: oauthApp.feed }
  }
  return GUIDED_APPS.find(app => app.id === id) ?? null
}

export function supplierApp(id: string): SupplierApp | null {
  return SUPPLIER_APPS.find(app => app.id === id) ?? null
}

/** Suppliers without a public OAuth API still get a login page for the bridge. */
export function supplierLoginUrl(id: string, app?: SupplierApp | null): string {
  return app?.loginUrl ?? appMeta(id)?.loginUrl ?? ''
}

const env = (...names: string[]) => {
  for (const name of names) {
    const value = process.env[name]?.trim()
    if (value) return value
  }
  return ''
}

/** The supplier's real consent screen is available only when keys are present. */
export function oauthCredentials(app: SupplierApp): { clientId: string; clientSecret: string } | null {
  const clientId = env(...app.clientIdVars)
  const clientSecret = env(...app.clientSecretVars)
  return clientId && clientSecret ? { clientId, clientSecret } : null
}

export function callbackUrl(app: SupplierApp, origin: string): string {
  return `${origin.replace(/\/$/, '')}/api/suppliers/oauth/callback?supplier=${app.id}`
}

/* -------------------------------------------------- supplier OAuth state */

const stateSecret = () =>
  process.env.AMAZON_STATE_SECRET?.trim()
  || process.env.CHECKOUT_GRANT_SECRET?.trim()
  || process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.slice(-32)
  || 'safedropship-supplier-state'

export type SupplierState = { uid: string; supplier: string; origin: string; issuedAt: number }

const b64 = (value: string) => Buffer.from(value).toString('base64url')

export function signSupplierState(input: { uid: string; supplier: string; origin: string }): string {
  const body = b64(JSON.stringify({ ...input, issuedAt: Date.now() }))
  const mac = createHmac('sha256', stateSecret()).update(body).digest('base64url')
  return `${body}.${mac}`
}

export function verifySupplierState(raw: unknown): SupplierState | null {
  if (typeof raw !== 'string' || !raw.includes('.')) return null
  const [body, mac] = raw.split('.')
  if (!body || !mac) return null
  const expected = createHmac('sha256', stateSecret()).update(body).digest('base64url')
  if (expected !== mac) return null
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SupplierState
    if (!parsed?.uid || !parsed?.supplier || !parsed?.origin) return null
    if (!Number.isFinite(parsed.issuedAt) || Date.now() - parsed.issuedAt > 15 * 60_000) return null
    if (!/^https?:\/\/[^/]+$/.test(parsed.origin)) return null
    return parsed
  } catch {
    return null
  }
}

/** Writes the authorized record the app pages read back. No credentials. */
export async function saveAuthorizedApp(
  uid: string,
  supplierId: string,
  fields: { account?: string; method: 'oauth' | 'guided' },
): Promise<boolean> {
  const meta = appMeta(supplierId)
  if (!meta) return false
  const { setDocument } = await import('./_firestore')
  return setDocument(`users/${uid}/installed_apps/${supplierId}`, {
    appId: supplierId,
    name: meta.name,
    status: 'authorized',
    installedAt: new Date().toISOString(),
    authorizedAt: new Date().toISOString(),
    account: fields.account ?? 'Supplier account',
    method: fields.method,
  })
}
