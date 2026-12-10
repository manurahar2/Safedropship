import { apiFetch, readApiError } from '../data/apiClient'

/**
 * 1-click Amazon connect, from the browser's side.
 *
 * The customer only picks a marketplace and presses Connect Amazon. The server
 * exchanges this deployment's own Amazon refresh token for an LWA access token,
 * which proves the credentials, and the store shows as Connected. This app is a
 * Private Developer app, so there is no OAuth consent redirect. No API key,
 * client secret or password is ever typed into, or stored by, the browser.
 */

export type AmazonMarketplace = {
  id: 'us' | 'uk' | 'ca' | 'de' | 'in'
  label: string
  region: string
  storefront: string
  host: string
}

export const AMAZON_MARKETPLACES: AmazonMarketplace[] = [
  { id: 'us', label: 'Amazon US', region: 'United States', storefront: 'Amazon.com', host: 'sellercentral.amazon.com' },
  { id: 'uk', label: 'Amazon UK', region: 'United Kingdom', storefront: 'Amazon.co.uk', host: 'sellercentral-europe.amazon.com' },
  { id: 'ca', label: 'Amazon CA', region: 'Canada', storefront: 'Amazon.ca', host: 'sellercentral.amazon.ca' },
  { id: 'de', label: 'Amazon DE', region: 'Germany', storefront: 'Amazon.de', host: 'sellercentral-europe.amazon.com' },
  { id: 'in', label: 'Amazon IN', region: 'India', storefront: 'Amazon.in', host: 'sellercentral.amazon.in' },
]

export const marketplaceById = (id: string): AmazonMarketplace =>
  AMAZON_MARKETPLACES.find(item => item.id === id) ?? AMAZON_MARKETPLACES[0]

export const amazonPlatformId = (marketplace: string) => `amazon-${marketplaceById(marketplace).id}`

export type AmazonConnectReply = {
  ok: boolean
  message: string
  sellerId?: string
  sellerIdConfigured?: boolean
}

/**
 * Asks the server to verify this deployment's Amazon credentials. The server
 * exchanges the refresh token for an LWA access token; a token Amazon accepts
 * means the store is connected. Nothing is redirected and no Amazon login is
 * asked for.
 */
export async function connectAmazon(marketplace: string): Promise<AmazonConnectReply> {
  try {
    const response = await apiFetch('/api/amazon/connect', {
      method: 'POST',
      body: JSON.stringify({ marketplace }),
    })
    const payload = (await response.json().catch(() => null)) as
      | { ok?: boolean; sellerId?: string; sellerIdConfigured?: boolean; error?: string }
      | null
    if (response.status === 404) {
      return { ok: false, message: 'The Amazon route is not served on this deployment.' }
    }
    if (!response.ok || payload?.ok !== true) {
      const failure = await readApiError(response)
      return { ok: false, message: payload?.error ?? failure.message }
    }
    return {
      ok: true,
      message: 'Connected',
      sellerId: payload.sellerId,
      sellerIdConfigured: payload.sellerIdConfigured === true,
    }
  } catch {
    return { ok: false, message: 'The server could not be reached to check the Amazon connection.' }
  }
}

export type AmazonPushItem = {
  id: string
  sku: string
  title: string
  description?: string
  price: number
  quantity?: number
  asin?: string
}

export type AmazonIssue = { sku?: string; message: string; severity?: string }

export type AmazonPushReply = {
  ok: boolean
  feedId?: string
  processingStatus?: 'IN_QUEUE' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED' | 'FATAL'
  issues: AmazonIssue[]
  error?: string
}

type AmazonReplyPayload = {
  ok?: boolean
  feedId?: string
  processingStatus?: AmazonPushReply['processingStatus']
  issues?: AmazonIssue[]
  error?: string
}

const normalise = (payload: AmazonReplyPayload | null, fallbackError: string): AmazonPushReply => ({
  ok: payload?.ok === true,
  feedId: payload?.feedId,
  processingStatus: payload?.processingStatus,
  issues: payload?.issues ?? [],
  error: payload?.ok === true ? payload?.error : payload?.error ?? fallbackError,
})

/**
 * Publishes the staged products to the authorized Amazon store.
 *
 * The browser sends SKUs, titles and prices only: the seller's refresh token and
 * the deployment's app credentials stay on the server, which builds and submits
 * the SP-API feed. A feed Amazon is still processing is polled a few times so the
 * reply usually carries the real per-SKU result instead of "queued".
 */
export async function pushToAmazon(marketplace: string, items: AmazonPushItem[]): Promise<AmazonPushReply> {
  let reply: AmazonPushReply
  try {
    const response = await apiFetch('/api/amazon/push', {
      method: 'POST',
      body: JSON.stringify({ marketplace, items }),
    })
    const payload = (await response.json().catch(() => null)) as AmazonReplyPayload | null
    if (!response.ok) {
      const failure = await readApiError(response)
      return { ok: false, issues: [], error: payload?.error ?? failure.message }
    }
    reply = normalise(payload, 'Amazon did not accept the feed.')
  } catch {
    return { ok: false, issues: [], error: 'The push request could not reach the server.' }
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (!reply.ok || !reply.feedId) return reply
    if (reply.processingStatus !== 'IN_QUEUE' && reply.processingStatus !== 'IN_PROGRESS') return reply
    await new Promise(resolve => setTimeout(resolve, 4000))
    const polled = await amazonFeedStatus(marketplace, reply.feedId)
    if (polled.ok) reply = { ...polled, feedId: reply.feedId }
  }
  return reply
}

/** The processing report for a feed this account submitted. */
export async function amazonFeedStatus(marketplace: string, feedId: string): Promise<AmazonPushReply> {
  try {
    const response = await apiFetch(`/api/amazon/feed?marketplace=${encodeURIComponent(marketplace)}&feedId=${encodeURIComponent(feedId)}`)
    const payload = (await response.json().catch(() => null)) as AmazonReplyPayload | null
    if (!response.ok) {
      const failure = await readApiError(response)
      return { ok: false, issues: [], error: payload?.error ?? failure.message }
    }
    return normalise(payload, 'Amazon did not return the feed status.')
  } catch {
    return { ok: false, issues: [], error: 'The feed status could not reach the server.' }
  }
}

