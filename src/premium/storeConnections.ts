import { PREMIUM_APPS, appById, isStorePlatform } from './appStore'
import { KEYS, getStored, setStored, useStored } from './store'
import { consumeShopifyReturn } from './shopify'
import { amazonPlatformId, consumeAmazonReturn, marketplaceById } from './amazon'
import { USERS_COLLECTION } from '../data/firebase'
import { getFirestoreClient } from '../data/firestore'
import { getValidSession } from '../data/authService'

/** A marketplace connection saved in this browser and mirrored to Firestore. */
export type PremiumStore = {
  platformId: string
  name: string
  url: string
  region: string
  /** Verified Seller / Merchant ID from the 2-step connection flow. */
  sellerId?: string
  /** Shopify domain once the Shopify app authorized this connection. */
  shop?: string
  /** True only when the platform itself handed back a token for this store. */
  oauth?: boolean
  /** Marketplace code for a store that belongs to a multi-marketplace platform (Amazon US, UK…). */
  marketplace?: string
  /** The state the platform reported, e.g. "Connected". */
  status?: string
  /** True while the store was authorized through the clearly labelled demo dialog. */
  demo?: boolean
  connectedAt: string
  lastSync?: string
}

/** Name, initial and colour of a store badge, including Amazon's five marketplaces. */
export function storeBadge(platformId: string): { name: string; initial: string; color: string } {
  const app = appById(platformId)
  if (app) return { name: app.name, initial: app.initial, color: app.color }
  const amazon = /^amazon-([a-z]{2})$/.exec(platformId)
  if (amazon) return { name: `Amazon ${amazon[1].toUpperCase()}`, initial: 'A', color: '#E47911' }
  return { name: platformId, initial: (platformId[0] ?? 'S').toUpperCase(), color: '#64748B' }
}

export const STORE_REGIONS = ['US', 'UK', 'CA', 'AU', 'EU', 'IN'] as const
export const STORE_PLATFORMS = PREMIUM_APPS.filter(isStorePlatform)

/**
 * Firestore mirror of a connection. Only the store label, URL, region and
 * timestamps are written — never an API key or token.
 */
async function syncStore(store: PremiumStore) {
  try {
    const session = await getValidSession()
    if (!session) return
    const { fs, db } = await getFirestoreClient()
    await fs.setDoc(
      fs.doc(db, USERS_COLLECTION, session.user.id, 'connections', store.platformId),
      {
        appId: store.platformId,
        name: store.name,
        kind: 'store',
        account: store.url || store.name,
        method: store.oauth ? 'oauth' : 'managed',
        region: store.region,
        sellerId: store.sellerId ?? '',
        shop: store.shop ?? '',
        marketplace: store.marketplace ?? '',
        status: store.status ?? 'Connected',
        demo: store.demo === true,
        oauth: store.oauth === true,
        connectedAt: store.connectedAt,
      },
      { merge: true },
    )
  } catch {
    /* rules, network or signed-out: the local connection stands */
  }
}

async function removeStore(platformId: string) {
  try {
    const session = await getValidSession()
    if (!session) return
    const { fs, db } = await getFirestoreClient()
    await fs.deleteDoc(fs.doc(db, USERS_COLLECTION, session.user.id, 'connections', platformId))
  } catch {
    /* rules, network or signed-out: the local disconnect stands */
  }
}

/**
 * Applies `?shopify=connected&shop=…` once, when the app loads after Shopify's
 * consent screen. It runs before the first render, so the store is already there
 * and no effect has to write state.
 */
function applyShopifyReturn(): PremiumStore | null {
  const shop = consumeShopifyReturn()
  if (!shop) return null
  const name = shop.replace(/\.myshopify\.com$/, '')
  const entry: PremiumStore = {
    platformId: 'shopify',
    name,
    url: shop,
    region: 'US',
    shop,
    oauth: true,
    connectedAt: new Date().toISOString(),
  }
  const current = getStored<PremiumStore[]>(KEYS.stores, [])
  setStored(KEYS.stores, [...current.filter(item => item.platformId !== 'shopify'), entry])
  return entry
}

/** The store Shopify just authorized, read once on load. */
export const shopifyReturnedStore = applyShopifyReturn()

/**
 * Applies `?amazon=connected&marketplace=…&selling_partner_id=…` once, after
 * Seller Central redirects the seller back. The store is already saved in
 * Firestore by the callback; this puts it in the shell without a re-read.
 */
function applyAmazonReturn(): { message: string; status: string; marketplace: string; sellingPartnerId: string; store?: PremiumStore } | null {
  const returned = consumeAmazonReturn()
  if (!returned) return null
  if (returned.status !== 'connected') return { ...returned, store: undefined }

  const meta = marketplaceById(returned.marketplace)
  const platformId = amazonPlatformId(returned.marketplace)
  const entry: PremiumStore = {
    platformId,
    name: meta.label,
    url: meta.host,
    region: meta.region,
    sellerId: returned.sellingPartnerId,
    marketplace: meta.id.toUpperCase(),
    status: 'Connected',
    oauth: true,
    connectedAt: new Date().toISOString(),
  }
  const current = getStored<PremiumStore[]>(KEYS.stores, [])
  setStored(KEYS.stores, [...current.filter(item => item.platformId !== platformId), entry])
  void syncStore(entry)
  return { ...returned, store: entry }
}

/** The Amazon store just authorized, read once on load. */
export const amazonReturned = applyAmazonReturn()

/** Connected stores, shared by the center, the Stores view and product import. */
export function useStoreConnections() {
  const [stores, setStores] = useStored<PremiumStore[]>(KEYS.stores, [])

  const connect = (input: {
    platformId: string
    name: string
    url: string
    region: string
    sellerId?: string
    shop?: string
    oauth?: boolean
    marketplace?: string
    status?: string
    demo?: boolean
  }) => {
    const entry: PremiumStore = {
      platformId: input.platformId,
      name: input.name.trim(),
      url: input.url.trim(),
      region: input.region,
      sellerId: input.sellerId?.trim(),
      shop: input.shop,
      oauth: input.oauth,
      marketplace: input.marketplace,
      status: input.status,
      demo: input.demo,
      connectedAt: new Date().toISOString(),
    }
    setStores(current => [...current.filter(item => item.platformId !== entry.platformId), entry])
    void syncStore(entry)
    return entry
  }

  const disconnect = (platformId: string) => {
    setStores(current => current.filter(item => item.platformId !== platformId))
    void removeStore(platformId)
  }

  const markSynced = (platformId: string) => {
    setStores(current => current.map(item => (
      item.platformId === platformId ? { ...item, lastSync: new Date().toISOString() } : item
    )))
  }

  return {
    stores,
    connect,
    disconnect,
    markSynced,
    isConnected: (platformId: string) => stores.some(item => item.platformId === platformId),
  }
}
