/**
 * POST /api/import-url
 *
 * Body: { url: string }
 *
 * Fetches a supplier product page server-side (no CORS in the way) and reads the
 * structured product data every one of these storefronts publishes: OpenGraph
 * tags, `product:price:amount` meta and schema.org JSON-LD offers, images and
 * variants. No API key is needed for this path.
 */

import { send, readBody, parseHttpUrl, fetchWithTimeout, type ApiRequest, type ApiResponse } from './_http.js'
import { requireUser } from './_auth.js'
import { parseProductDetail, type LiveSupplierName } from './_liveParse.js'

const READER = 'https://r.jina.ai/'

/**
 * Reads a page through the text renderer the search already uses.
 *
 * AliExpress and 1688 refuse a datacentre address, so the direct read above
 * comes back as a bot page with no product tags. The renderer reads the page
 * from its own address, and `X-Return-Format: html` keeps the meta tags and the
 * JSON-LD block that the product data comes from.
 */
async function readThroughReader(url: string, html: boolean): Promise<string> {
  const key = process.env.JINA_API_KEY?.trim() ?? ''
  const headers: Record<string, string> = html
    ? { Accept: 'text/html', 'X-Return-Format': 'html' }
    : { Accept: 'text/plain' }
  let response = key
    ? await fetchWithTimeout(`${READER}${url}`, { headers: { ...headers, Authorization: `Bearer ${key}` } }, 20000)
    : undefined
  /* A key with no credit left answers 401 or 402; the free read still works. */
  if (!response || response.status === 401 || response.status === 402) {
    response = await fetchWithTimeout(`${READER}${url}`, { headers }, 25000)
  }
  if (!response.ok) throw new Error(`the reader answered ${response.status}`)
  return response.text()
}

type Body = { url?: string }

const ALLOWED_HOSTS = [
  'aliexpress.com', 'aliexpress.us', 'alibaba.com', '1688.com',
  'cjdropshipping.com', 'dsers.com', 'www.aliexpress.com', 'm.aliexpress.com',
  'm.1688.com', 'detail.1688.com', 'www.alibaba.com', 'm.alibaba.com',
]

function supplierFor(host: string) {
  const clean = host.replace(/^www\./, '').toLowerCase()
  if (clean.includes('aliexpress')) return { id: 'aliexpress', label: 'AliExpress' }
  if (clean.includes('1688')) return { id: '1688', label: '1688' }
  if (clean.includes('alibaba')) return { id: 'alibaba', label: 'Alibaba' }
  if (clean.includes('cjdropshipping')) return { id: 'cj', label: 'CJ Dropshipping' }
  if (clean.includes('dsers')) return { id: 'dsers', label: 'DSers' }
  return null
}

const ALLOWED = (host: string) => {
  const clean = host.toLowerCase()
  return ALLOWED_HOSTS.some(allowed => clean === allowed || clean.endsWith(`.${allowed}`))
}

/** Page titles that mean the site answered with a wall, not with a product. */
const BLOCKED_TITLE = /maintaining|just a moment|access denied|security verification|are you a robot|captcha|attention required|error|not found|forbidden/i

/**
 * The same product on the addresses a supplier answers to.
 * AliExpress hides a desktop datacentre read behind a maintaining page but
 * answers its mobile address, and 1688 does the same for `m.1688.com`.
 */
function urlVariants(url: URL): string[] {
  const href = url.toString()
  const host = url.hostname.toLowerCase()
  const aliexpressId = /\/item\/(\d+)\.html/.exec(url.pathname)?.[1]
  const offerId = /\/offer\/(\d+)\.html/.exec(url.pathname)?.[1]
  const list = [href]
  if (aliexpressId && host.includes('aliexpress')) {
    list.push(`https://m.aliexpress.com/item/${aliexpressId}.html`)
    list.push(`https://www.aliexpress.us/item/${aliexpressId}.html`)
  }
  if (offerId && host.includes('1688')) {
    list.push(`https://m.1688.com/offer/${offerId}.html`)
  }
  return [...new Set(list)].slice(0, 3)
}

function decodeEntities(value: string) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
}

function meta(html: string, ...keys: string[]) {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]*content=["']([^"']+)["']`, 'i'),
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["']${escaped}["']`, 'i'),
    ]
    for (const pattern of patterns) {
      const match = html.match(pattern)
      if (match?.[1]) return decodeEntities(match[1]).trim()
    }
  }
  return ''
}

function collectJsonLd(html: string): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = []
  const blocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ?? []
  for (const block of blocks) {
    const json = block.replace(/^[\s\S]*?>/, '').replace(/<\/script>$/i, '').trim()
    try {
      const parsed = JSON.parse(json) as unknown
      const push = (value: unknown) => {
        if (!value || typeof value !== 'object') return
        if (Array.isArray(value)) { value.forEach(push); return }
        found.push(value as Record<string, unknown>)
        const graph = (value as Record<string, unknown>)['@graph']
        if (Array.isArray(graph)) graph.forEach(push)
      }
      push(parsed)
    } catch {
      /* a malformed block must not fail the import */
    }
  }
  return found
}

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : value ? [value] : [])

const httpImages = (value: unknown): string[] =>
  asArray(value)
    .map(item => (typeof item === 'string' ? item : typeof item === 'object' && item ? (item as Record<string, unknown>).url : ''))
    .map(item => (typeof item === 'string' ? item.trim() : ''))
    .filter(item => /^https?:\/\//i.test(item))
    .map(item => item.replace(/^http:\/\//i, 'https://'))

const toPrice = (value: unknown): number => {
  if (value && typeof value === 'object') {
    const offer = value as Record<string, unknown>
    return toPrice(offer.price ?? offer.lowPrice ?? offer.highPrice)
  }
  const raw = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(/[^0-9.]/g, ''))
  return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : 0
}

/** Pure parser, exported so it can be exercised against fixtures without a network call. */
export function parseProductPage(html: string, url: URL, supplier: { id: string; label: string } | null) {
  const blocks = collectJsonLd(html)
  const productBlock = blocks.find(block => {
    const type = block['@type']
    return type === 'Product' || (Array.isArray(type) && type.includes('Product'))
  }) ?? blocks.find(block => block.name && (block.offers || block.image)) ?? {}

  const title = String(
    productBlock.name
      ?? meta(html, 'og:title', 'twitter:title', 'title')
      ?? '',
  ).trim()

  const images = [
    ...httpImages(productBlock.image),
    meta(html, 'og:image', 'og:image:secure_url', 'twitter:image', 'image'),
  ].filter((item, index, all) => item && all.indexOf(item) === index)

  const offers = asArray(productBlock.offers)[0] as Record<string, unknown> | undefined
  const price = toPrice(offers?.price ?? offers?.lowPrice)
    || toPrice(meta(html, 'product:price:amount', 'og:price:amount', 'itemprop:price'))
  const currency = String(offers?.priceCurrency ?? meta(html, 'product:price:currency', 'og:price:currency') ?? 'USD').toUpperCase()
  const shipping = toPrice(meta(html, 'product:shipping:amount'))
  const description = String(productBlock.description ?? meta(html, 'og:description', 'description') ?? '').slice(0, 600)

  const variants = asArray(productBlock.hasVariant ?? productBlock.variants).map((variant, index) => {
    const item = variant as Record<string, unknown>
    return {
      label: String(item.name ?? item.sku ?? `Variant ${index + 1}`),
      price: toPrice(item.offers) || undefined,
    }
  })

  if (!title || (!images.length && !price)) return null

  return {
    title,
    description,
    image: images[0] ?? '',
    images: images.slice(0, 8),
    price,
    shipping,
    currency,
    variants: variants.slice(0, 20),
    supplier: supplier?.id ?? 'aliexpress',
    supplierLabel: supplier?.label ?? 'Supplier',
    url: url.toString(),
    live: true,
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  if (!(await requireUser(req, res))) return

  const body = readBody<Body>(req) ?? {}
  const url = parseHttpUrl(body.url)
  if (!url) {
    send(res, 400, { ok: false, error: 'Paste a full product link, including https://' })
    return
  }
  if (!ALLOWED(url.hostname)) {
    send(res, 400, {
      ok: false,
      error: 'That domain is not supported yet. Use AliExpress, 1688, Alibaba, CJ Dropshipping or DSers product links.',
    })
    return
  }

  const supplier = supplierFor(url.hostname)
  if (!supplier) {
    send(res, 400, { ok: false, error: 'That domain is not supported yet.' })
    return
  }

  let html = ''
  try {
    const response = await fetchWithTimeout(url.toString(), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
    }, 12000)
    if (!response.ok) {
      send(res, 502, {
        ok: false,
        error: `The supplier page answered ${response.status}. It may be blocking automated reads — open the link and import it from the Chrome extension instead.`,
      })
      return
    }
    html = await response.text()
  } catch {
    send(res, 502, {
      ok: false,
      error: 'Could not reach that supplier page. Check the link, then try again or use the Chrome extension.',
    })
    return
  }

  /* A page with a title but no photo and no price is a bot or "maintaining"
     page, not a product, so it counts as a miss and the next address is tried. */
  const complete = (value: ReturnType<typeof parseProductPage>) =>
    Boolean(value && value.title && (value.image || value.price > 0) && !BLOCKED_TITLE.test(value.title))

  let product = parseProductPage(html, url, supplier)
  if (!complete(product)) product = null
  let readBy: 'direct' | 'reader-html' | 'reader-text' = 'direct'

  /* The storefronts refuse a datacentre read and their desktop address also
     answers with a bot page, so the mobile and country addresses are tried
     through the renderer before the import is called a failure. */
  const addresses = urlVariants(url)
  for (const address of addresses) {
    if (product) break
    try {
      const rendered = await readThroughReader(address, true)
      const parsed = parseProductPage(rendered, url, supplier)
      if (complete(parsed)) {
        product = parsed
        readBy = 'reader-html'
        break
      }
    } catch {
      /* the text read below is the next chance */
    }
    try {
      const text = await readThroughReader(address, false)
      const detail = supplier.id === 'dsers' ? null : parseProductDetail(supplier.id as LiveSupplierName, text)
      if (detail && detail.title && !BLOCKED_TITLE.test(detail.title) && (detail.image || detail.price > 0)) {
        product = {
          title: detail.title,
          description: '',
          image: detail.image,
          images: detail.image ? [detail.image] : [],
          price: detail.price,
          shipping: 0,
          currency: 'USD',
          variants: [],
          supplier: supplier.id,
          supplierLabel: supplier.label,
          url: url.toString(),
          live: true,
        }
        readBy = 'reader-text'
        break
      }
    } catch {
      /* try the next address */
    }
  }

  if (!product) {
    send(res, 422, {
      ok: false,
      error: 'That page did not expose product data. Open the product and use the SafeDropship Chrome extension, or check that the link points at a single product.',
    })
    return
  }

  send(res, 200, { ok: true, product, readBy })
}
