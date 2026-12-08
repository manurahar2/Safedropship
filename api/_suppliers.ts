/**
 * Multi-supplier sourcing adapters.
 *
 * Every credential is the platform's: it lives in this deployment's Vercel
 * environment variables and never travels to a browser or a customer's Firestore
 * document. Customers search, filter and import without any setup step.
 *
 * AliExpress and CJ expose live keyword search. 1688, Alibaba and DSers have no
 * public keyword endpoint we can sign for a tenant, so they answer with a quiet
 * "catalog" status while the app keeps serving the verified catalogue and the
 * URL importer (which works on those domains) for those suppliers.
 */

import { createHmac } from 'node:crypto'
import { fetchWithTimeout } from './_http.js'

export type SupplierId = 'aliexpress' | '1688' | 'cj' | 'alibaba' | 'dsers'

/**
 * Suppliers the page-reading live search can also answer for. They have no
 * platform API of ours to sign, so their rows carry these ids instead of an
 * adapter id — the label always names the supplier the page came from.
 */
export type LiveSupplierId =
  | 'amazon' | 'aliexpress' | 'alibaba' | '1688' | 'cj'
  | 'made-in-china' | 'banggood' | 'lightinthebox' | 'dhgate' | 'temu'
  | 'global-sources' | 'spocket' | 'zendrop'

export type SourcedProduct = {
  id: string
  title: string
  image: string
  images: string[]
  supplier: SupplierId | LiveSupplierId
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
  /** Adapter id, or a marketplace app id for suppliers without a keyword feed. */
  id: string
  label: string
  ok: boolean
  /** 'live' = supplier API answered, 'catalog' = SafeDropship catalogue covers it. */
  mode: 'live' | 'catalog'
  message: string
  results: number
}

type Provider = {
  id: SupplierId
  label: string
  envKeys: string[]
}

export const SUPPLIERS: Provider[] = [
  { id: 'aliexpress', label: 'AliExpress', envKeys: ['ALIEXPRESS_APP_KEY', 'ALIEXPRESS_APP_SECRET'] },
  { id: '1688', label: '1688', envKeys: ['ONE688_API_KEY', 'ONE688_API_SECRET', 'ALIBABA_1688_APP_KEY', 'ALIBABA_1688_APP_SECRET'] },
  { id: 'cj', label: 'CJ Dropshipping', envKeys: ['CJ_API_KEY', 'CJ_EMAIL'] },
  { id: 'alibaba', label: 'Alibaba', envKeys: ['ALIBABA_API_KEY', 'ALIBABA_API_SECRET', 'ALIBABA_APP_KEY', 'ALIBABA_APP_SECRET'] },
  { id: 'dsers', label: 'DSers', envKeys: ['DSERS_API_KEY'] },
]

const env = (...names: string[]) => {
  for (const name of names) {
    const value = process.env[name]?.trim()
    if (value) return value
  }
  return ''
}

export function providerFor(id: SupplierId) {
  return SUPPLIERS.find(item => item.id === id)
}

/** The platform keys the AliExpress adapter signs its calls with. */
export const aliExpressConfigured = () =>
  Boolean(env('ALIEXPRESS_APP_KEY') && env('ALIEXPRESS_APP_SECRET'))

/** The platform keys the CJ adapter signs its calls with. */
export const cjConfigured = () => Boolean(env('CJ_API_KEY') && env('CJ_EMAIL'))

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

type Row = Record<string, unknown>

async function searchAliExpress(query: string): Promise<SourcedProduct[]> {
  const key = env('ALIEXPRESS_APP_KEY')
  const secret = env('ALIEXPRESS_APP_SECRET')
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
  const trackingId = env('ALIEXPRESS_TRACKING_ID')
  if (trackingId) params.tracking_id = trackingId

  const signed = { ...params, sign: aliexpressSign(params, secret) }
  const response = await fetchWithTimeout(`https://api-sg.aliexpress.com/sync?${new URLSearchParams(signed)}`, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`AliExpress responded ${response.status}`)

  const payload = (await response.json()) as {
    aliexpress_affiliate_product_query_response?: {
      resp_result?: { result?: { products?: { product?: Row[] } } }
    }
  }
  const rows = payload.aliexpress_affiliate_product_query_response?.resp_result?.result?.products?.product ?? []

  return rows.map((row, index) => {
    const image = firstImage(row.product_main_image_url, row.product_small_image_urls)
    return {
      id: String(row.product_id ?? `ae-${index}`),
      title: String(row.product_title ?? 'AliExpress product'),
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
  const payload = (await response.json()) as { data?: { accessToken?: string }; message?: string }
  const token = payload?.data?.accessToken
  if (!token) throw new Error(payload?.message || 'CJ rejected the platform key')
  return token
}

async function searchCj(query: string): Promise<SourcedProduct[]> {
  const key = env('CJ_API_KEY')
  const email = env('CJ_EMAIL')
  if (!key || !email) return []

  const token = await cjToken(email, key)
  const params = new URLSearchParams({ pageNum: '1', pageSize: '20', productNameEn: query })
  const response = await fetchWithTimeout(`https://developers.cjdropshipping.com/api2.0/v1/product/list?${params}`, {
    headers: { 'CJ-Access-Token': token, Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`CJ responded ${response.status}`)

  const payload = (await response.json()) as { data?: { list?: Row[] } }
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
        ? (row.variants as Row[]).slice(0, 12).map(variant => ({
            label: String(variant.variantNameEn ?? variant.variantKey ?? 'Variant'),
            price: toPrice(variant.variantSellPrice) || undefined,
          }))
        : [],
      url: String(row.productLink ?? `https://www.cjdropshipping.com/product/${row.pid ?? ''}`),
      live: true,
    }
  }).filter(item => item.title && /^https?:\/\//.test(item.url))
}

export type SearchOutcome = {
  status: SupplierStatus
  results: SourcedProduct[]
}

export async function searchSupplier(id: SupplierId, query: string): Promise<SearchOutcome> {
  const provider = providerFor(id)
  const label = provider?.label ?? id

  const catalogOnly = (message: string): SearchOutcome => ({
    status: { id, label, ok: false, mode: 'catalog', message, results: 0 },
    results: [],
  })

  if (id === 'aliexpress' && !aliExpressConfigured()) {
    return catalogOnly('AliExpress catalogue is served from SafeDropship’s verified catalog for this keyword.')
  }
  if (id === 'cj' && !cjConfigured()) {
    return catalogOnly('CJ catalogue is served from SafeDropship’s verified catalog for this keyword.')
  }

  try {
    if (id === 'aliexpress') {
      const results = await searchAliExpress(query)
      return {
        status: { id, label, ok: true, mode: 'live', message: results.length ? `${results.length} live products` : 'No live matches for that keyword', results: results.length },
        results,
      }
    }
    if (id === 'cj') {
      const results = await searchCj(query)
      return {
        status: { id, label, ok: true, mode: 'live', message: results.length ? `${results.length} live products` : 'No live matches for that keyword', results: results.length },
        results,
      }
    }
    return catalogOnly(`${label} products are sourced through SafeDropship’s verified catalog and the URL importer.`)
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'the supplier API did not answer'
    return {
      status: { id, label, ok: false, mode: 'catalog', message: `${label} live feed is busy — showing catalogue matches. (${detail})`, results: 0 },
      results: [],
    }
  }
}
