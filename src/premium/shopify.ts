import { apiFetch, readApiError } from '../data/apiClient'

/**
 * Shopify's server routes from the browser's side.
 *
 * The app secret and the store's access token stay on the server: this module
 * only asks for a consent link and posts the staged products to be published.
 */

export type ShopifyShop = { shop: string; name: string; connectedAt: string }

export type ShopifyPushItem = {
  id: string
  title: string
  description: string
  price: number
  image?: string
  sku?: string
}

export type ShopifyPushResult = {
  id: string
  ok: boolean
  productId?: string
  handle?: string
  error?: string
}

/** `my-store.myshopify.com` → `my-store`, for the store's label. */
export const shopifyLabel = (shop: string) => shop.replace(/\.myshopify\.com$/, '')

const NOT_CONFIGURED = 'This deployment has no Shopify app keys yet (SHOPIFY_API_KEY / SHOPIFY_API_SECRET).'

/** Returns the consent URL, or the reason the connection cannot start. */
export async function startShopifyConnect(shopInput: string): Promise<{ url?: string; error?: string }> {
  try {
    const response = await apiFetch('/api/shopify/connect', {
      method: 'POST',
      body: JSON.stringify({ shop: shopInput, origin: window.location.origin }),
    })
    if (!response.ok) {
      const failure = await readApiError(response)
      return { error: failure.status === 503 ? NOT_CONFIGURED : failure.message }
    }
    const payload = (await response.json()) as { url?: string }
    return payload.url ? { url: payload.url } : { error: 'The server did not return a Shopify consent link.' }
  } catch {
    return { error: 'The server could not be reached to start the Shopify connection.' }
  }
}

/** Which stores this account really authorized, and whether the app is set up. */
export async function shopifyShops(): Promise<{ configured: boolean; shops: ShopifyShop[] }> {
  try {
    const response = await apiFetch('/api/shopify/status')
    if (!response.ok) return { configured: false, shops: [] }
    const payload = (await response.json()) as { configured?: boolean; shops?: ShopifyShop[] }
    return { configured: payload.configured === true, shops: payload.shops ?? [] }
  } catch {
    return { configured: false, shops: [] }
  }
}

export async function disconnectShopify(shop: string): Promise<boolean> {
  try {
    const response = await apiFetch('/api/shopify/disconnect', {
      method: 'POST',
      body: JSON.stringify({ shop }),
    })
    return response.ok
  } catch {
    return false
  }
}

export type ShopifyPushReply = {
  pushed: number
  failed: number
  results: ShopifyPushResult[]
  error?: string
}

/** Publishes the products to the shop; the reply says per product what happened. */
export async function pushToShopify(shop: string, items: ShopifyPushItem[]): Promise<ShopifyPushReply> {
  try {
    const response = await apiFetch('/api/shopify/push', {
      method: 'POST',
      body: JSON.stringify({ shop, items }),
    })
    if (!response.ok) {
      const failure = await readApiError(response)
      return { pushed: 0, failed: items.length, results: [], error: failure.message }
    }
    const payload = (await response.json()) as Partial<ShopifyPushReply>
    return {
      pushed: payload.pushed ?? 0,
      failed: payload.failed ?? 0,
      results: payload.results ?? [],
    }
  } catch {
    return { pushed: 0, failed: items.length, results: [], error: 'The push request could not reach the server.' }
  }
}

/** Reads and clears `?shopify=connected&shop=…` after Shopify sends the seller back. */
export function consumeShopifyReturn(): string | null {
  if (typeof window === 'undefined') return null
  const url = new URL(window.location.href)
  const shop = url.searchParams.get('shop')
  if (url.searchParams.get('shopify') !== 'connected' || !shop) return null
  url.searchParams.delete('shopify')
  url.searchParams.delete('shop')
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  return shop
}
