/**
 * POST /api/search-products
 *
 * Body: { q: string, supplier?: SupplierId | 'all' }
 *
 * Runs the keyword against every requested supplier in parallel using the
 * deployment's own platform credentials, and always answers 200 with a
 * per-supplier status so one supplier being slow never blanks the page.
 */

import { send, readBody, type ApiRequest, type ApiResponse } from './_http'
import { requireUser } from './_auth'
import {
  SUPPLIERS, searchSupplier,
  type SupplierId, type SupplierStatus, type SourcedProduct,
} from './_suppliers'

type Body = {
  q?: string
  supplier?: SupplierId | 'all'
}

const isSupplier = (value: unknown): value is SupplierId =>
  typeof value === 'string' && SUPPLIERS.some(item => item.id === value)

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use POST or GET.' })
    return
  }
  if (!(await requireUser(req, res))) return

  const body = req.method === 'GET' ? ({} as Body) : (readBody<Body>(req) ?? {})
  const queryParam = typeof req.query?.q === 'string' ? req.query.q : undefined
  const supplierParam = typeof req.query?.supplier === 'string' ? req.query.supplier : undefined

  const query = String(body.q ?? queryParam ?? '').trim()
  const requested = body.supplier ?? supplierParam ?? 'all'
  if (query.length < 2) {
    send(res, 400, { ok: false, error: 'Enter at least two characters to search.' })
    return
  }

  const targets = requested === 'all' || !isSupplier(requested)
    ? SUPPLIERS.map(item => item.id)
    : [requested]

  const outcomes = await Promise.all(targets.map(id => searchSupplier(id, query)))

  const results: SourcedProduct[] = []
  const seen = new Set<string>()
  for (const outcome of outcomes) {
    for (const item of outcome.results) {
      const dedupeKey = `${item.supplier}:${item.id}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      results.push(item)
    }
  }

  const statuses: SupplierStatus[] = outcomes.map(outcome => outcome.status)

  // Mandatory rule: total landed cost (item + shipping) ascending, every supplier
  // mixed together, so the absolute cheapest product is always first.
  const landed = (item: SourcedProduct) => Math.round((item.price + item.shipping) * 100) / 100
  results.sort((a, b) => landed(a) - landed(b))

  send(res, 200, {
    ok: true,
    query,
    results: results.map(item => ({ ...item, priceTotal: landed(item) })),
    suppliers: statuses,
    liveSuppliers: statuses.filter(status => status.mode === 'live' && status.results > 0).length,
  })
}
