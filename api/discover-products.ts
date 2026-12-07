/**
 * GET /api/discover-products?tab=high-demanding|top-trending|top-rated
 *
 * Signed-in only. Runs a small set of category queries against every supplier
 * adapter using the deployment's own credentials, then keeps only rows that fit
 * the tab and returns them cheapest-first. Nothing here needs a customer key; when
 * a supplier has no keys the app falls back to its verified catalogue.
 */

import { send, type ApiRequest, type ApiResponse } from './_http.js'
import { requireUser } from './_auth.js'
import { searchSupplier, type SourcedProduct, type SupplierId } from './_suppliers.js'

type Tab = 'high-demanding' | 'top-trending' | 'top-rated'

const TABS: Tab[] = ['high-demanding', 'top-trending', 'top-rated']

const QUERIES: Record<Tab, string[]> = {
  'high-demanding': ['phone accessories', 'kitchen gadget'],
  'top-trending': ['viral tiktok gadget', 'portable blender'],
  'top-rated': ['wireless earbuds', 'led strip light'],
}

const SUPPLIERS: SupplierId[] = ['cj', 'aliexpress', 'alibaba', '1688', 'dsers']

const total = (item: SourcedProduct) => Math.round((item.price + item.shipping) * 100) / 100

/** Published sold/listed counts, normalised to a 0-100 demand index. */
export function demandScore(item: SourcedProduct): number | null {
  const raw = item.sold ?? ''
  const match = raw.match(/([\d,.]+)\s*(k|m)?/i)
  if (!match) return null
  const base = Number(match[1].replace(/,/g, ''))
  if (!Number.isFinite(base)) return null
  const multiplier = /k/i.test(match[2] ?? '') ? 1000 : /m/i.test(match[2] ?? '') ? 1_000_000 : 1
  const value = base * multiplier
  return Math.max(1, Math.min(100, Math.round(Math.log10(value + 1) * 25)))
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use GET.' })
    return
  }
  if (!(await requireUser(req, res))) return

  const requested = String(req.query?.tab ?? '').trim() as Tab
  const tab = TABS.includes(requested) ? requested : 'high-demanding'

  const queries = QUERIES[tab]
  const tasks: Promise<SourcedProduct[]>[] = []
  for (const query of queries) {
    for (const supplier of SUPPLIERS) {
      tasks.push(searchSupplier(supplier, query).then(outcome => outcome.results).catch(() => []))
    }
  }

  const batches = await Promise.all(tasks)
  const seen = new Set<string>()
  const merged: (SourcedProduct & { demandIndex: number | null; priceTotal: number })[] = []

  for (const item of batches.flat()) {
    const key = `${item.supplier}:${item.id}`
    if (seen.has(key)) continue
    seen.add(key)
    const score = demandScore(item)
    if (tab === 'top-rated' && (item.rating ?? 0) < 4.7) continue
    if (tab === 'high-demanding' && (score ?? 0) < 40) continue
    merged.push({ ...item, demandIndex: score, priceTotal: total(item) })
  }

  /* An unpublished price is not a cheap deal, so unpriced rows follow the priced
     ones instead of leading a cheapest-first list. */
  const unpriced = (item: { price: number }) => (item.price > 0 ? 0 : 1)
  merged.sort((a, b) => unpriced(a) - unpriced(b) || a.priceTotal - b.priceTotal)

  send(res, 200, {
    ok: true,
    tab,
    results: merged.slice(0, 48),
    total: merged.length,
    cheapest: merged[0]?.priceTotal ?? null,
  })
}
