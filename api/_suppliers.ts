/**
 * Multi-supplier sourcing adapters.
 *
 * Every supplier is searched through its own official API. A supplier only
 * returns live rows when it has usable credentials: either the user's own key
 * (sent with the request from Settings → Stores & Suppliers) or the deployment's
 * environment variables. Suppliers that cannot answer without a key report a
 * structured `needsKey` status instead of failing the whole search.
 */

import { createHmac } from 'node:crypto'
import { fetchWithTimeout } from './_http'

export type SupplierId = 'aliexpress' | '1688' | 'cj' | 'alibaba' | 'dsers'

export type SourcedProduct = {
  id: string
  title: string
  image: string
  images: string[]
  supplier: SupplierId
  supplierLabel: string
  price: number
  shipping: number
  moq?: number
  rating?: number
  sold?: string
  variants: { label: string; price?: number }[]
  url: string
  live: boolean
}

export type SupplierStatus = {
  id: SupplierId
  label: string
  ok: boolean
  configured: boolean
  needsKey: boolean
  message: string
  results: number
}

export type SupplierCredentials = { key?: string; secret?: string; account?: string }

type Provider = {
  id: SupplierId
  label: string
  /** Env vars, in order, that make this supplier live without a user key. */
  envKeys: string[]
  credentialHint: string
  docs: string
}

export const SUPPLIERS: Provider[] = [
  {
    id: 'aliexpress',
    label: 'AliExpress',
    envKeys: ['ALIEXPRESS_APP_KEY', 'ALIEXPRESS_APP_SECRET'],
    credentialHint: 'AliExpress Open Platform App Key + App Secret',
    docs: 'https://portals.aliexpress.com/',
  },
  {
    id: '1688',
    label: '1688',
    envKeys: ['ALIBABA_1688_APP_KEY', 'ALIBABA_1688_APP_SECRET'],
    credentialHint: '1688 Open Platform App Key + App Secret',
    docs: 'https://open.1688.com/',
  },
  {
    id: 'cj',
    label: 'CJ Dropshipping',
    envKeys: ['CJ_API_KEY', 'CJ_EMAIL'],
    credentialHint: 'CJ API Key + the account email it belongs to',
    docs: 'https://developers.cjdropshipping.com/',
  },
  {
    id: 'alibaba',
    label: 'Alibaba',
    envKeys: ['ALIBABA_APP_KEY', 'ALIBABA_APP_SECRET'],
    credentialHint: 'Alibaba.com Open Platform App Key + App Secret',
    docs: 'https://open.alibaba.com/',
  },
  {
    id: 'dsers',
    label: 'DSers',
    envKeys: ['DSERS_API_KEY'],
    credentialHint: 'DSers partner API key',
    docs: 'https://www.dsers.com/',
  },
]

const env = (name: string) => process.env[name]?.trim() || ''

export function providerFor(id: SupplierId) {
  return SUPPLIERS.find(item => item.id === id)
}

/** Resolves the credentials to use: the user's own key wins over the deployment's env. */
export function resolveCredentials(id: SupplierId, supplied?: SupplierCredentials) {
  const provider = providerFor(id)
  const key = supplied?.key?.trim() || (provider ? env(provider.envKeys[0]) : '')
  const secret = supplied?.secret?.trim() || (provider && provider.envKeys[1] ? env(provider.envKeys[1]) : '')
  const account = supplied?.account?.trim() || ''
  return { key, secret, account }
}

const toPrice = (value: unknown): number => {
  const raw = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(/[^0-9.]/g, ''))
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : 0
}

const firstImage = (...candidates: unknown[]) => {
  for (const candidate of candidates) {
    const value = typeof candidate === 'string' ? candidate.trim() : ''
    if (/^https?:\/\//i.test(value)) return value.replace(/^http:\/\//i, 'https://')
  }
  return ''
}

/* ------------------------------------------------------------ AliExpress */

function aliexpressSign(params: Record<string, string>, secret: string) {
  const base = Object.keys(params)
    .sort()
    .map(key => `${key}${params[key]}`)
    .join('')
  return createHmac('sha256', secret).update(base).digest('hex').toUpperCase()
}

type AliExpressItem = Record<string, unknown>

async function searchAliExpress(query: string, credentials: SupplierCredentials): Promise<SourcedProduct[]> {
  const { key, secret, account } = resolveCredentials('aliexpress', credentials)
  if (!key || !secret) return []

  const params: Record<string, string> = {
    app_key: key,
    method: 'aliexpress.affiliate.product.query',
    format: 'json',
    v: '2.0',
    sign_method: 'sha256',
    timestamp: String(Date.now()),
    keywords: query,
    page_no: '1',
    page_size: '20',
    target_currency: 'USD',
    target_language: 'EN',
    ship_to_country: 'US',
    sort: 'LAST_VOLUME_DESC',
  }
  if (account) params.tracking_id = account

  const signed = { ...params, sign: aliexpressSign(params, secret) }
  const response = await fetchWithTimeout(`https://api-sg.aliexpress.com/sync?${new URLSearchParams(signed)}`, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`AliExpress responded ${response.status}`)

  const payload = (await response.json()) as {
    aliexpress_affiliate_product_query_response?: {
      resp_result?: { result?: { products?: { product?: AliExpressItem[] } } }
    }
  }
  const rows = payload.aliexpress_affiliate_product_query_response?.resp_result?.result?.products?.product ?? []

  return rows.map((row, index) => {
    const title = String(row.product_title ?? 'AliExpress product')
    const image = firstImage(row.product_main_image_url, row.product_small_image_urls)
    return {
      id: String(row.product_id ?? `ae-${index}`),
      title,
      image,
      images: image ? [image] : [],
      supplier: 'aliexpress' as const,
      supplierLabel: 'AliExpress',
      price: toPrice(row.target_sale_price ?? row.sale_price),
      shipping: toPrice(row.target_shipping_fee ?? row.shipping_fee),
      rating: row.evaluate_rate ? toPrice(String(row.evaluate_rate).replace('%', '')) / 20 : undefined,
      sold: row.lastest_volume ? `${row.lastest_volume} sold` : undefined,
      variants: [],
      url: firstImage(row.promotion_link, row.product_detail_url) || String(row.product_detail_url ?? ''),
      live: true,
    }
  }).filter(item => item.title && item.url)
}

/* ------------------------------------------------------- CJ Dropshipping */

async function cjToken(email: string, apiKey: string) {
  const response = await fetchWithTimeout('https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: apiKey }),
  })
  if (!response.ok) throw new Error(`CJ auth responded ${response.status}`)
  const payload = (await response.json()) as { result?: boolean; data?: { accessToken?: string }; message?: string }
  const token = payload?.data?.accessToken
  if (!token) throw new Error(payload?.message || 'CJ rejected the API key')
  return token
}

async function searchCj(query: string, credentials: SupplierCredentials): Promise<SourcedProduct[]> {
  const { key, account } = resolveCredentials('cj', credentials)
  if (!key || !account) return []

  const token = await cjToken(account, key)
  const params = new URLSearchParams({
    pageNum: '1',
    pageSize: '20',
    productNameEn: query,
    categoryId: '',
  })
  const response = await fetchWithTimeout(`https://developers.cjdropshipping.com/api2.0/v1/product/list?${params}`, {
    headers: { 'CJ-Access-Token': token, Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`CJ responded ${response.status}`)

  const payload = (await response.json()) as {
    data?: { list?: Record<string, unknown>[] }
    message?: string
  }
  const rows = payload?.data?.list ?? []

  return rows.map((row, index) => {
    const image = firstImage(row.productImage, row.productImageSet)
    return {
      id: String(row.pid ?? row.productSku ?? `cj-${index}`),
      title: String(row.productNameEn ?? row.productName ?? 'CJ product'),
      image,
      images: image ? [image] : [],
      supplier: 'cj' as const,
      supplierLabel: 'CJ Dropshipping',
      price: toPrice(row.sellPrice ?? row.productPrice),
      shipping: toPrice(row.shippingFee ?? row.deliveryFee),
      moq: 1,
      sold: row.listedNum ? `${row.listedNum} listed` : undefined,
      variants: Array.isArray(row.variants)
        ? (row.variants as Record<string, unknown>[]).slice(0, 12).map(variant => ({
            label: String(variant.variantNameEn ?? variant.variantKey ?? 'Variant'),
            price: toPrice(variant.variantSellPrice) || undefined,
          }))
        : [],
      url: String(row.productLink ?? `https://www.cjdropshipping.com/product/${row.pid ?? ''}`),
      live: true,
    }
  }).filter(item => item.title && /^https?:\/\//.test(item.url))
}

/* ---------------------------------------------------- key-gated suppliers */

/**
 * 1688, Alibaba and DSers all require method-level approval on an Open Platform
 * app before their search endpoints answer. Rather than invent products, they
 * report exactly what is missing so the UI can send the user to Settings.
 */
function gatedMessage(id: SupplierId, hasKey: boolean) {
  if (id === 'dsers') {
    return 'DSers has no public product-search API — it resells AliExpress catalogues. Connect DSers to import your mappings, or paste a DSers/AliExpress product link into Import by URL.'
  }
  if (!hasKey) return `${providerFor(id)?.label} live search needs your ${providerFor(id)?.credentialHint}.`
  return `${providerFor(id)?.label} accepted the key but the search method still needs namespace approval on your Open Platform app. Paste a product link into Import by URL meanwhile.`
}

export type SearchOutcome = {
  status: SupplierStatus
  results: SourcedProduct[]
}

export async function searchSupplier(
  id: SupplierId,
  query: string,
  credentials: SupplierCredentials,
): Promise<SearchOutcome> {
  const provider = providerFor(id)
  const label = provider?.label ?? id
  if (!provider) {
    return { status: { id, label, ok: false, configured: false, needsKey: true, message: 'Unknown supplier', results: 0 }, results: [] }
  }
  const { key, secret, account } = resolveCredentials(id, credentials)
  const configured = id === 'cj' ? Boolean(key && account) : Boolean(key && secret)

  if (!configured) {
    return {
      status: { id, label, ok: false, configured: false, needsKey: true, message: gatedMessage(id, false), results: 0 },
      results: [],
    }
  }

  try {
    if (id === 'aliexpress') {
      const results = await searchAliExpress(query, credentials)
      return {
        status: { id, label, ok: true, configured, needsKey: false, message: results.length ? `${results.length} live products` : 'No live matches for that keyword', results: results.length },
        results,
      }
    }
    if (id === 'cj') {
      const results = await searchCj(query, credentials)
      return {
        status: { id, label, ok: true, configured, needsKey: false, message: results.length ? `${results.length} live products` : 'No live matches for that keyword', results: results.length },
        results,
      }
    }
    return {
      status: { id, label, ok: false, configured, needsKey: false, message: gatedMessage(id, true), results: 0 },
      results: [],
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'the supplier API did not answer'
    return {
      status: { id, label, ok: false, configured, needsKey: false, message: `${label} search failed: ${detail}`, results: 0 },
      results: [],
    }
  }
}
