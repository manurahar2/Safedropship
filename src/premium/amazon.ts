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
  /** Filled by Auto-fill; the server never overrides a value that is already set. */
  productType?: string
  attributes?: Record<string, unknown[]>
}

export type AmazonAutofillField = {
  name: string
  value: string | number | string[]
  source: 'supplier' | 'rule' | 'ai'
}

export type AmazonAutofillReply = {
  ok: boolean
  error?: string
  ai: boolean
  aiConfigured?: boolean
  model?: string
  productType?: string
  candidates?: string[]
  fields?: AmazonAutofillField[]
  attributes?: Record<string, unknown[]>
  missing?: string[]
  note?: string
}

/** The supplier data the server needs to pick a product type and fill its fields. */
export type AmazonSupplierProduct = {
  title: string
  description?: string
  price?: number
  category?: string
  brand?: string
  material?: string
  color?: string
  supplier?: string
  countryOfOrigin?: string
  specs?: Record<string, string>
}

/**
 * Fills the Amazon fields of one product: Amazon's own product type search, the
 * required attributes of that type, then the values from the supplier data and
 * from OpenRouter. Nothing is pushed.
 */
export async function autofillAmazonProduct(
  marketplace: string,
  product: AmazonSupplierProduct,
): Promise<AmazonAutofillReply> {
  try {
    const response = await apiFetch('/api/amazon/autofill', {
      method: 'POST',
      body: JSON.stringify({ marketplace, product }),
    })
    const payload = (await response.json().catch(() => null)) as
      | { ok?: boolean; aiConfigured?: boolean; results?: (AmazonAutofillReply & { title?: string })[]; error?: string }
      | null
    if (!response.ok) {
      const failure = await readApiError(response)
      return { ok: false, ai: false, error: payload?.error ?? failure.message }
    }
    const first = payload?.results?.[0]
    if (!first || first.ok !== true) {
      return { ok: false, ai: false, error: first?.error ?? 'Amazon did not answer with the fields.' }
    }
    return { ...first, ok: true, ai: first.ai === true, aiConfigured: payload?.aiConfigured === true }
  } catch {
    return { ok: false, ai: false, error: 'The autofill request could not reach the server.' }
  }
}

export type AmazonIssue = { sku?: string; message: string; severity?: string }

export type AmazonPushReply = {
  ok: boolean
  feedId?: string
  processingStatus?: 'IN_QUEUE' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED' | 'FATAL'
  issues: AmazonIssue[]
  error?: string
  /** Products the server did not reach in one call; they are sent again. */
  pending?: { sku: string; title: string }[]
  /** Per SKU: the product type chosen and the required fields still empty. */
  autofill?: { sku: string; productType: string; missing: string[]; fields: number; note?: string }[]
  autofillNote?: string
}

type AmazonReplyPayload = {
  ok?: boolean
  feedId?: string
  processingStatus?: AmazonPushReply['processingStatus']
  issues?: AmazonIssue[]
  error?: string
  pending?: { sku: string; title: string }[]
  autofill?: AmazonPushReply['autofill']
  autofillNote?: string
}

const normalise = (payload: AmazonReplyPayload | null, fallbackError: string): AmazonPushReply => ({
  ok: payload?.ok === true,
  feedId: payload?.feedId,
  processingStatus: payload?.processingStatus,
  issues: payload?.issues ?? [],
  error: payload?.ok === true ? payload?.error : payload?.error ?? fallbackError,
  pending: payload?.pending,
  autofill: payload?.autofill,
  autofillNote: payload?.autofillNote,
})

/**
 * Publishes the staged products to the authorized Amazon store.
 *
 * The browser sends SKUs, titles and prices only: the seller's refresh token and
 * the deployment's app credentials stay on the server, which builds and submits
 * the SP-API feed. A feed Amazon is still processing is polled a few times so the
 * reply usually carries the real per-SKU result instead of "queued".
 */
export async function pushToAmazon(
  marketplace: string,
  items: AmazonPushItem[],
  options: { autoFill?: boolean } = {},
): Promise<AmazonPushReply> {
  let remaining = items
  const issues: AmazonIssue[] = []
  const autofill: NonNullable<AmazonPushReply['autofill']> = []
  let reply: AmazonPushReply = { ok: false, issues: [], error: 'Amazon did not accept the feed.' }

  /* The server fills and pushes what fits in one call and answers the rest as
     `pending`, so a long list never dies on a function timeout. */
  for (let round = 0; round < 6 && remaining.length > 0; round += 1) {
    const batch = remaining
    try {
      const response = await apiFetch('/api/amazon/push', {
        method: 'POST',
        body: JSON.stringify({
          marketplace,
          autoFill: options.autoFill === true,
          items: batch.map(item => ({
            id: item.id,
            sku: item.sku,
            title: item.title,
            description: item.description,
            price: item.price,
            quantity: item.quantity ?? 1,
            asin: item.asin,
            productType: item.productType,
            extraAttributes: item.attributes,
          })),
        }),
      })
      const payload = (await response.json().catch(() => null)) as AmazonReplyPayload | null
      if (!response.ok) {
        const failure = await readApiError(response)
        return { ok: false, issues, error: payload?.error ?? failure.message, autofill }
      }
      reply = normalise(payload, 'Amazon did not accept the feed.')
    } catch {
      return { ok: false, issues, error: 'The push request could not reach the server.', autofill }
    }

    issues.push(...(reply.issues ?? []))
    if (reply.autofill) autofill.push(...reply.autofill)

    /* A slow feed is polled a few times so the reply carries the real result. */
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (!reply.ok || !reply.feedId) break
      if (reply.processingStatus !== 'IN_QUEUE' && reply.processingStatus !== 'IN_PROGRESS') break
      await new Promise(resolve => setTimeout(resolve, 4000))
      const polled = await amazonFeedStatus(marketplace, reply.feedId)
      if (polled.ok) reply = { ...reply, ...polled, feedId: reply.feedId }
    }

    const pendingSkus = new Set((reply.pending ?? []).map(entry => entry.sku))
    if (pendingSkus.size === 0) break
    remaining = remaining.filter(item => pendingSkus.has(item.sku))
    if (!reply.ok) break
  }

  return { ...reply, issues, autofill, pending: undefined }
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

