/**
 * Amazon Selling Partner API client for the serverless routes in `api/amazon.ts`.
 *
 * Only `node:` built-ins and `fetch` are used, so Vercel's Node runtime runs this
 * file as-is. The seller's LWA refresh token never leaves the server: it is read
 * from Firestore, exchanged for a short-lived access token here, and only the
 * resulting feed id / per-product result is sent back to the browser.
 *
 * Listings are pushed with the Feeds API (2021-06-30):
 *   1. createFeedDocument  → presigned upload URL + feedDocumentId
 *   2. PUT the JSON_LISTINGS_FEED body to that URL
 *   3. createFeed          → feedId
 *   4. getFeed / getFeedDocument → the processing report, per SKU
 */

import { gunzipSync } from 'node:zlib'
import { fetchWithTimeout } from './_http.js'

export const MARKETPLACES: Record<
  string,
  { name: string; region: string; id: string; endpoint: string; locale: string; currency: string }
> = {
  us: {
    name: 'Amazon US',
    region: 'United States',
    id: 'ATVPDKIKX0DER',
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    locale: 'en_US',
    currency: 'USD',
  },
  uk: {
    name: 'Amazon UK',
    region: 'United Kingdom',
    id: 'A1F83G8C2ARO7P',
    endpoint: 'https://sellingpartnerapi-eu.amazon.com',
    locale: 'en_GB',
    currency: 'GBP',
  },
  ca: {
    name: 'Amazon CA',
    region: 'Canada',
    id: 'A1AM78C64UM0Y8',
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    locale: 'en_CA',
    currency: 'CAD',
  },
  de: {
    name: 'Amazon DE',
    region: 'Germany',
    id: 'A1PA6795UKMFR9',
    endpoint: 'https://sellingpartnerapi-eu.amazon.com',
    locale: 'de_DE',
    currency: 'EUR',
  },
  in: {
    name: 'Amazon IN',
    region: 'India',
    id: 'A21TJRUUN4KGV',
    endpoint: 'https://sellingpartnerapi-eu.amazon.com',
    locale: 'en_IN',
    currency: 'INR',
  },
}

export const marketplaceOf = (value: unknown): string => {
  const code = String(value ?? '').trim().toLowerCase()
  return code in MARKETPLACES ? code : 'us'
}

/**
 * A pasted value often keeps its quotes, a leading "Bearer", or a line break.
 * Amazon answers those with invalid_client / invalid_grant, so they are removed.
 */
const cleanSecret = (value?: string) =>
  (value ?? '')
    .replace(/[\r\n\t]/g, '')
    .trim()
    .replace(/^['"`]|['"`]$/g, '')
    .trim()
    .replace(/^Bearer\s+/i, '')
    .trim()

export const lwaClientId = () => cleanSecret(process.env.AMAZON_SPAPI_CLIENT_ID)

export const lwaClientSecret = () => cleanSecret(process.env.AMAZON_SPAPI_CLIENT_SECRET)

/**
 * This deployment's own refresh token. A Private Developer app is authorized once
 * in Seller Central and the token is kept in the Vercel environment, so no seller
 * ever goes through an OAuth consent redirect.
 */
export const refreshTokenEnv = () => cleanSecret(process.env.AMAZON_SPAPI_REFRESH_TOKEN)

/** The merchant token Amazon expects as `sellerId` in a listings feed header. */
export const sellerIdEnv = () => cleanSecret(process.env.AMAZON_SPAPI_SELLER_ID)

/**
 * Exchanges a refresh token for a one-hour LWA access token.
 *
 * The failure reason matters: `invalid_client` names the client id or secret,
 * `invalid_grant` names the refresh token. Only Amazon's short code is kept, so
 * no credential can reach a log or a reply.
 */
export async function lwaExchange(refreshToken: string): Promise<{ token: string } | { error: string }> {
  const clientId = lwaClientId()
  const clientSecret = lwaClientSecret()
  if (!clientId || !clientSecret || !refreshToken) return { error: 'not_configured' }
  try {
    const response = await fetchWithTimeout(
      'https://api.amazon.com/auth/o2/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
          client_id: clientId,
          client_secret: clientSecret,
        }),
      },
      12000,
    )
    const payload = (await response.json().catch(() => null)) as
      | { access_token?: string; error?: string; error_description?: string }
      | null
    if (response.ok && payload?.access_token) return { token: payload.access_token }
    const detail = [payload?.error, payload?.error_description].filter(Boolean).join(': ')
    return { error: detail.replace(/[^A-Za-z0-9 _.,:'()-]/g, '').slice(0, 120) || `http_${response.status}` }
  } catch {
    return { error: 'unreachable' }
  }
}

export type AmazonPushInput = {
  id: string
  sku: string
  title: string
  description?: string
  price: number
  quantity?: number
  asin?: string
  productType?: string
  brand?: string
  /** A UPC (12 digits) or EAN (13 digits) barcode for a product without an ASIN. */
  externalProductId?: string
  bulletPoints?: string[]
  countryOfOrigin?: string
  manufacturer?: string
  material?: string
  color?: string
  listPrice?: number
  numberOfItems?: number
  partNumber?: string
  compatibleDevices?: string
  compatiblePhoneModels?: string
  warrantyDescription?: string
  /**
   * Attributes worked out by the autofill step (Product Type Definitions API +
   * OpenRouter). They are merged last, so a value the seller typed still wins.
   */
  extraAttributes?: Record<string, unknown[]>
}

export type AmazonMessage = {
  messageId: number
  sku: string
  operationType: 'UPDATE'
  productType: string
  requirements: 'LISTING'
  attributes: Record<string, unknown[]>
}

/**
 * One JSON_LISTINGS_FEED message per product. Offer-only listings are the shape
 * Amazon accepts for a dropshipped SKU: the seller's price, stock and condition
 * on a product that already has an ASIN, or a new offer Amazon validates itself.
 * Anything Amazon rejects is reported back per SKU instead of being swallowed.
 */
export function buildFeedMessages(
  items: AmazonPushInput[],
  marketplace: string,
): AmazonMessage[] {
  const meta = MARKETPLACES[marketplace] ?? MARKETPLACES.us
  return items.map((item, index) => {
    const attributes: Record<string, unknown[]> = {
      item_name: [{ value: item.title.slice(0, 200), language_tag: meta.locale, marketplace_id: meta.id }],
      condition_type: [{ value: 'new_new' }],
      fulfillment_availability: [
        { fulfillment_channel_code: 'DEFAULT', quantity: Math.max(0, Math.floor(item.quantity ?? 1)) },
      ],
      purchasable_offer: [
        {
          currency: meta.currency,
          marketplace_id: meta.id,
          our_price: [
            {
              schedule: [
                { value_with_tax: Math.round(Math.max(0.01, Number(item.price) || 0.01) * 100) / 100 },
              ],
            },
          ],
        },
      ],
    }
    if (item.brand) {
      attributes.brand = [{ value: item.brand.trim().slice(0, 50), language_tag: meta.locale, marketplace_id: meta.id }]
    }
    const text = (value: string) => [{ value, language_tag: meta.locale, marketplace_id: meta.id }]
    if (item.description) attributes.product_description = text(item.description.slice(0, 2000))
    if (item.bulletPoints?.length) {
      attributes.bullet_point = item.bulletPoints.slice(0, 5).map((point) => text(point.slice(0, 500))[0])
    }
    if (item.countryOfOrigin) attributes.country_of_origin = [{ value: item.countryOfOrigin.toUpperCase(), marketplace_id: meta.id }]
    if (item.manufacturer) attributes.manufacturer = text(item.manufacturer)
    if (item.material) attributes.material = text(item.material)
    if (item.color) attributes.color = text(item.color)
    if (item.listPrice) {
      attributes.list_price = [{ value: item.listPrice, currency: meta.currency, marketplace_id: meta.id }]
    }
    if (item.numberOfItems) attributes.number_of_items = [{ value: item.numberOfItems, marketplace_id: meta.id }]
    if (item.partNumber) attributes.part_number = [{ value: item.partNumber, marketplace_id: meta.id }]
    if (item.compatibleDevices) attributes.compatible_devices = text(item.compatibleDevices)
    if (item.compatiblePhoneModels) attributes.compatible_phone_models = text(item.compatiblePhoneModels)
    if (item.warrantyDescription) attributes.warranty_description = text(item.warrantyDescription)
    attributes.supplier_declared_has_product_identifier_exemption = [{ value: true, marketplace_id: meta.id }]
    /* Autofilled attributes fill only the gaps: a value that already exists is
       kept, because the seller's own data is more reliable than a guess. */
    for (const [name, value] of Object.entries(item.extraAttributes ?? {})) {
      if (!(name in attributes) && Array.isArray(value) && value.length > 0) attributes[name] = value
    }
    const message: AmazonMessage = {
      messageId: index + 1,
      sku: item.sku.slice(0, 40),
      operationType: 'UPDATE',
      productType: (item.productType || 'PRODUCT').toUpperCase(),
      requirements: 'LISTING',
      attributes,
    }
    return message
  })
}

/** The document Amazon expects: a header, then one message per SKU. */
export function buildFeedDocument(items: AmazonPushInput[], marketplace: string, sellerId: string) {
  const meta = MARKETPLACES[marketplace] ?? MARKETPLACES.us
  return {
    header: {
      sellerId,
      version: '2.0',
      issueLocale: meta.locale,
    },
    messages: buildFeedMessages(items, marketplace),
  }
}

const headers = (accessToken: string) => ({
  'x-amz-access-token': accessToken,
  'Content-Type': 'application/json',
  Accept: 'application/json',
  'User-Agent': 'SafeDropship/1.0 (Language=TypeScript)',
})

export type FeedSubmission =
  | { ok: true; feedId: string; feedDocumentId: string }
  | { ok: false; status: number; error: string; code?: string }

/**
 * createFeedDocument → PUT the body → createFeed. Three calls, one result; a
 * failure at any step is reported with Amazon's own message and HTTP status.
 */
export async function submitListingsFeed(input: {
  accessToken: string
  marketplace: string
  sellerId: string
  items: AmazonPushInput[]
}): Promise<FeedSubmission> {
  const meta = MARKETPLACES[input.marketplace] ?? MARKETPLACES.us
  const document = buildFeedDocument(input.items, input.marketplace, input.sellerId)
  const body = JSON.stringify(document)

  try {
    const created = await fetchWithTimeout(
      `${meta.endpoint}/feeds/2021-06-30/documents`,
      {
        method: 'POST',
        headers: headers(input.accessToken),
        body: JSON.stringify({ contentType: 'application/json; charset=UTF-8' }),
      },
      15000,
    )
    const createdPayload = (await created.json().catch(() => null)) as
      | { feedDocumentId?: string; url?: string; errors?: { message?: string }[] }
      | null
    if (!created.ok || !createdPayload?.feedDocumentId || !createdPayload.url) {
      return {
        ok: false,
        status: created.status,
        error: createdPayload?.errors?.[0]?.message || `Amazon refused the feed document (${created.status}).`,
      }
    }

    /* The presigned URL expires in about five minutes, so the body is uploaded
       immediately and with the exact content type that was declared. */
    const upload = await fetchWithTimeout(
      createdPayload.url,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body,
      },
      20000,
    )
    if (!upload.ok) {
      return {
        ok: false,
        status: upload.status,
        error: `Amazon refused the feed upload (${upload.status}).`,
      }
    }

    const feed = await fetchWithTimeout(
      `${meta.endpoint}/feeds/2021-06-30/feeds`,
      {
        method: 'POST',
        headers: headers(input.accessToken),
        body: JSON.stringify({
          feedType: 'JSON_LISTINGS_FEED',
          marketplaceIds: [meta.id],
          inputFeedDocumentId: createdPayload.feedDocumentId,
        }),
      },
      15000,
    )
    const feedPayload = (await feed.json().catch(() => null)) as
      | { feedId?: string; errors?: { message?: string }[] }
      | null
    if (!feed.ok || !feedPayload?.feedId) {
      return {
        ok: false,
        status: feed.status,
        error: feedPayload?.errors?.[0]?.message || `Amazon refused the feed (${feed.status}).`,
      }
    }

    return { ok: true, feedId: feedPayload.feedId, feedDocumentId: createdPayload.feedDocumentId }
  } catch (error) {
    return {
      ok: false,
      status: 502,
      error: error instanceof Error ? error.message : 'The Amazon feed request did not answer.',
    }
  }
}

export type FeedIssue = { sku?: string; messageId?: number; code?: string; message: string; severity?: string }

export type FeedStatus =
  | {
      ok: true
      feedId: string
      processingStatus: 'IN_QUEUE' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED' | 'FATAL'
      issues: FeedIssue[]
      reportUrl?: string
    }
  | { ok: false; status: number; error: string }

/** getFeed, then the processing report when Amazon has finished the feed. */
export async function feedStatus(input: {
  accessToken: string
  marketplace: string
  feedId: string
}): Promise<FeedStatus> {
  const meta = MARKETPLACES[input.marketplace] ?? MARKETPLACES.us
  try {
    const response = await fetchWithTimeout(
      `${meta.endpoint}/feeds/2021-06-30/feeds/${encodeURIComponent(input.feedId)}?marketplaceIds=${meta.id}`,
      { method: 'GET', headers: headers(input.accessToken) },
      12000,
    )
    const payload = (await response.json().catch(() => null)) as
      | {
          feedId?: string
          processingStatus?: string
          resultFeedDocumentId?: string
          errors?: { message?: string }[]
        }
      | null
    if (!response.ok || !payload?.feedId) {
      return {
        ok: false,
        status: response.status,
        error: payload?.errors?.[0]?.message || `Amazon did not return the feed status (${response.status}).`,
      }
    }

    const processingStatus = (payload.processingStatus ?? 'IN_QUEUE') as
      | 'IN_QUEUE'
      | 'IN_PROGRESS'
      | 'DONE'
      | 'CANCELLED'
      | 'FATAL'

    if (!payload.resultFeedDocumentId || processingStatus === 'IN_QUEUE' || processingStatus === 'IN_PROGRESS') {
      return { ok: true, feedId: payload.feedId, processingStatus, issues: [] }
    }

    const report = await fetchWithTimeout(
      `${meta.endpoint}/feeds/2021-06-30/documents/${encodeURIComponent(payload.resultFeedDocumentId)}`,
      { method: 'GET', headers: headers(input.accessToken) },
      12000,
    )
    const reportPayload = (await report.json().catch(() => null)) as
      | { url?: string; compressionAlgorithm?: string; errors?: { message?: string }[] }
      | null
    if (!report.ok || !reportPayload?.url) {
      return {
        ok: true,
        feedId: payload.feedId,
        processingStatus,
        issues: [{
          message: reportPayload?.errors?.[0]?.message || 'Amazon finished the feed but its report could not be read.',
          severity: 'WARNING',
        }],
      }
    }

    const body = await fetchWithTimeout(reportPayload.url, { method: 'GET' }, 15000)
    const raw = Buffer.from(await body.arrayBuffer())
    /* Amazon gzips the report and says so in `compressionAlgorithm`. Some reports
       are plain text, so the gzip magic bytes (1f 8b) decide when unzipping is needed. */
    const isGzip = reportPayload.compressionAlgorithm === 'GZIP' || (raw[0] === 0x1f && raw[1] === 0x8b)
    const text = isGzip ? gunzipSync(raw).toString('utf8') : raw.toString('utf8')
    return {
      ok: true,
      feedId: payload.feedId,
      processingStatus,
      issues: parseProcessingReport(text),
      reportUrl: reportPayload.url,
    }
  } catch (error) {
    return {
      ok: false,
      status: 502,
      error: error instanceof Error ? error.message : 'The Amazon feed status did not answer.',
    }
  }
}

/**
 * The JSON_LISTINGS_FEED report carries `issues` per message; older reports are
 * one error per line. Both shapes are read into the same list, keyed by SKU when
 * Amazon reports one.
 */
export function parseProcessingReport(text: string): FeedIssue[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  try {
    const parsed = JSON.parse(trimmed) as {
      issues?: { messageId?: number; code?: string; message?: string; severity?: string; sku?: string }[]
      messages?: { messageId?: number; sku?: string; issues?: { code?: string; message?: string; severity?: string }[] }[]
    }
    const fromTop = (parsed.issues ?? []).map(issue => ({
      messageId: issue.messageId,
      sku: issue.sku,
      code: issue.code,
      message: issue.message ?? 'Amazon reported an issue.',
      severity: issue.severity ?? 'ERROR',
    }))
    const fromMessages = (parsed.messages ?? []).flatMap(message =>
      (message.issues ?? []).map(issue => ({
        messageId: message.messageId,
        sku: message.sku,
        code: issue.code,
        message: issue.message ?? 'Amazon reported an issue.',
        severity: issue.severity ?? 'ERROR',
      })),
    )
    return [...fromTop, ...fromMessages]
  } catch {
    return trimmed
      .split('\n')
      .filter(line => line.trim() && !/^sku\s*,/i.test(line))
      .slice(0, 50)
      .map(line => ({ message: line.trim().slice(0, 400), severity: 'ERROR' }))
  }
}
