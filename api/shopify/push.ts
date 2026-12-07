/**
 * POST /api/shopify/push
 *
 * Body: { shop: string, items: [{ id, title, description, price, image?, sku? }] }
 *
 * Publishes the staged import list to the seller's own Shopify store with the
 * token stored by the OAuth callback. Nothing is created through an unauthenticated
 * path: the caller must be signed in and must own that shop connection.
 *
 * One `productSet` call per product creates the title, description, price, SKU and
 * photo together, so a half-published product cannot be left behind.
 */

import { readBody, send, type ApiRequest, type ApiResponse } from '../_http'
import { requireUser } from '../_auth'
import { normalizeShop, readShopConnection, shopifyGraphql, shopifyKey } from '../_shopify'

type PushItem = {
  id?: string
  title?: string
  description?: string
  price?: number
  image?: string
  sku?: string
}

type PushResult = {
  id: string
  ok: boolean
  productId?: string
  handle?: string
  error?: string
}

const PRODUCT_SET = `
mutation PushProduct($input: ProductSetInput!) {
  productSet(input: $input, synchronous: true) {
    product { id handle title }
    userErrors { field message }
  }
}` 

type ProductSetData = {
  productSet?: {
    product?: { id: string; handle: string; title: string } | null
    userErrors?: { field?: string[]; message: string }[]
  } | null
}

const MAX_ITEMS = 20

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  if (!shopifyKey()) {
    send(res, 503, { ok: false, code: 'not_configured', error: 'Shopify is not switched on for this deployment yet.' })
    return
  }

  const body = readBody<{ shop?: string; items?: PushItem[] }>(req) ?? {}
  const shop = normalizeShop(body.shop)
  const items = Array.isArray(body.items) ? body.items.slice(0, MAX_ITEMS) : []
  if (!shop) {
    send(res, 400, { ok: false, error: 'Choose the Shopify store to publish to.' })
    return
  }
  if (items.length === 0) {
    send(res, 400, { ok: false, error: 'Select at least one product to push.' })
    return
  }

  const connection = await readShopConnection(user.uid, shop)
  if (!connection?.token) {
    send(res, 409, {
      ok: false,
      code: 'not_connected',
      error: `Reconnect ${shop.replace(/\.myshopify\.com$/, '')} with Shopify — this account has no stored access token for it.`,
    })
    return
  }

  const results: PushResult[] = []
  for (const item of items) {
    const id = String(item.id ?? '')
    const title = String(item.title ?? '').trim()
    const price = Number(item.price)
    if (title.length < 5) {
      results.push({ id, ok: false, error: 'The title needs at least 5 characters.' })
      continue
    }
    if (!(price > 0)) {
      results.push({ id, ok: false, error: 'The selling price must be above zero.' })
      continue
    }

    const input: Record<string, unknown> = {
      title,
      descriptionHtml: String(item.description ?? '').trim(),
      status: 'ACTIVE',
      vendor: 'Safe Dropship',
      productOptions: [{ name: 'Title', values: [{ name: 'Default Title' }] }],
      variants: [{
        price: price.toFixed(2),
        sku: String(item.sku ?? '').trim() || undefined,
        optionValues: [{ optionName: 'Title', name: 'Default Title' }],
      }],
    }
    if (item.image) {
      input.files = [{ originalSource: String(item.image), alt: title, contentType: 'IMAGE' }]
    }

    const reply = await shopifyGraphql<ProductSetData>(shop, connection.token, PRODUCT_SET, { input })
    if (!reply.ok) {
      const reason = reply.errors?.[0]?.message
        || (reply.status === 401 ? 'Shopify rejected the stored token — reconnect the store.' : `Shopify answered ${reply.status}.`)
      results.push({ id, ok: false, error: reason })
      continue
    }

    const problems = reply.data?.productSet?.userErrors ?? []
    const product = reply.data?.productSet?.product
    if (problems.length > 0 || !product) {
      results.push({
        id,
        ok: false,
        error: problems[0]?.message ?? 'Shopify did not create the product.',
      })
      continue
    }
    results.push({ id, ok: true, productId: product.id, handle: product.handle })
  }

  const pushed = results.filter(result => result.ok).length
  send(res, 200, {
    ok: pushed > 0 || results.length === 0,
    shop,
    pushed,
    failed: results.length - pushed,
    results,
  })
}
