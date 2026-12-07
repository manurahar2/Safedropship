/**
 * POST /api/search-products
 *
 * Body: { q: string, supplier?: SupplierId | 'all', installedOnly?: boolean }
 *
 * Runs the keyword against every requested supplier in parallel using the
 * deployment's own platform credentials, and always answers 200 with a
 * per-supplier status so one supplier being slow never blanks the page.
 *
 * With `installedOnly: true` the target list comes from the caller's authorized
 * `users/{uid}/installed_apps`, so the big yellow search only queries the apps the
 * customer actually installed. Apps without a public keyword API still report a
 * catalogue status, so the customer sees which suppliers were scanned.
 *
 * When every adapter comes back empty — the usual case until a deployment holds
 * supplier API keys — the keyword is answered by the page-reading live search
 * (`_liveSearch.ts`, the same job behind /api/live-search), so this route always
 * returns real supplier rows for a keyword instead of an empty list.
 */

import { send, readBody, type ApiRequest, type ApiResponse } from './_http.js'
import { requireUser } from './_auth.js'
import { listDocuments } from './_firestore.js'
import { appMeta } from './_supplierApps.js'
import {
  SUPPLIERS, searchSupplier,
  type LiveSupplierId, type SupplierId, type SupplierStatus, type SourcedProduct,
} from './_suppliers.js'
import { runLiveSearch } from './_liveSearch.js'
import { isCachedKeyword, quotaMessage, takeSearch } from './_rateLimit.js'
import { LIVE_SUPPLIER_NAMES, type LiveRow, type LiveSupplierName } from './_liveParse.js'
import { rankRows } from '../src/premium/relevance.js'

/** The live page search names its suppliers, the adapters use ids. */
const LIVE_IDS: Record<LiveSupplierName, LiveSupplierId> = {
  'AliExpress': 'aliexpress',
  'Alibaba': 'alibaba',
  '1688': '1688',
  'CJ Dropshipping': 'cj',
  'Made-in-China': 'made-in-china',
  'Banggood': 'banggood',
  'LightInTheBox': 'lightinthebox',
  'DHgate': 'dhgate',
  'Temu': 'temu',
  'Global Sources': 'global-sources',
  'Spocket': 'spocket',
  'Zendrop': 'zendrop',
}

/** The live-search supplier that answers for an adapter id, when there is one. */
const LIVE_NAMES: Partial<Record<SupplierId, LiveSupplierName>> = {
  aliexpress: 'AliExpress',
  alibaba: 'Alibaba',
  '1688': '1688',
  cj: 'CJ Dropshipping',
}

/** One live-search row as a sourcing result, keeping every published field as-is. */
const fromLiveRow = (row: LiveRow): SourcedProduct => {
  const supplier = LIVE_IDS[row.supplier]
  const moq = row.moq ? Number(String(row.moq).replace(/[^0-9.]/g, '')) : 0
  return {
    id: `${supplier}-${row.id || row.url}`,
    title: row.title,
    image: row.image,
    images: row.image ? [row.image] : [],
    supplier,
    supplierLabel: row.supplier,
    price: row.price,
    shipping: 0,
    moq: Number.isFinite(moq) && moq > 0 ? moq : undefined,
    rating: row.rating,
    sold: row.sold,
    variants: [],
    url: row.url,
    live: true,
  }
}

/**
 * One page-reading pass for a keyword, mapped onto sourcing results. Extracted so
 * the handler can repeat it when the reader drops every page of the first pass.
 */
async function livePass(
  options: { q: string; supplier: LiveSupplierName | 'all' },
  allowed: Set<LiveSupplierName>,
  query: string,
): Promise<{ relevant: SourcedProduct[]; statuses: SupplierStatus[] }> {
  const live = await runLiveSearch(options).catch(() => null)
  if (!live) return { relevant: [], statuses: [] }

  const usable = live.items.filter(row => allowed.has(row.supplier) && row.title && row.url)
  /* A supplier that answered with only its keyword page is not a product: those
     rows are dropped unless that page is all the keyword got. */
  const products = usable.filter(row => !row.collection)
  const rows = products.length > 0 ? products : usable
  const seenLive = new Set<string>()
  const mapped: SourcedProduct[] = []
  for (const row of rows) {
    if (seenLive.has(row.url)) continue
    seenLive.add(row.url)
    mapped.push(fromLiveRow(row))
  }

  const statuses: SupplierStatus[] = live.statuses
    .filter(status => allowed.has(status.supplier))
    .map(status => ({
      id: LIVE_IDS[status.supplier],
      label: status.supplier,
      ok: status.count > 0,
      mode: status.count > 0 ? 'live' as const : 'catalog' as const,
      message: status.message,
      results: status.count,
    }))

  return { relevant: rankRows(mapped, query), statuses }
}

type Body = {
  q?: string
  supplier?: SupplierId | 'all'
  installedOnly?: boolean
}

const isSupplier = (value: unknown): value is SupplierId =>
  typeof value === 'string' && SUPPLIERS.some(item => item.id === value)

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    send(res, 405, { ok: false, error: 'Use POST or GET.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = req.method === 'GET' ? ({} as Body) : (readBody<Body>(req) ?? {})
  const queryParam = typeof req.query?.q === 'string' ? req.query.q : undefined
  const supplierParam = typeof req.query?.supplier === 'string' ? req.query.supplier : undefined
  const installedParam = req.query?.installedOnly

  const query = String(body.q ?? queryParam ?? '').trim()
  const requested = body.supplier ?? supplierParam ?? 'all'
  const installedOnly = body.installedOnly === true || installedParam === 'true' || installedParam === '1'

  if (query.length < 2) {
    send(res, 400, { ok: false, error: 'Enter at least two characters to search.' })
    return
  }

  const installedApps = installedOnly
    ? (await listDocuments(`users/${user.uid}/installed_apps`, 60))
        .filter(entry => entry.data.status === 'authorized')
    : []

  // Each installed app maps onto the sourcing adapter that can answer for it.
  const feedTargets: SupplierId[] = []
  const extraStatuses: SupplierStatus[] = []
  for (const entry of installedApps) {
    const meta = appMeta(entry.id)
    const feed = meta?.feed
    if (feed && !feedTargets.includes(feed)) feedTargets.push(feed)
    if (!feed) {
      extraStatuses.push({
        id: entry.id,
        label: meta?.name ?? entry.id,
        ok: false,
        mode: 'catalog',
        message: `${meta?.name ?? entry.id} has no public keyword API — use Import by URL for its links.`,
        results: 0,
      })
    }
  }

  let targets: SupplierId[]
  if (installedOnly) {
    targets = feedTargets
    if (targets.length === 0) {
      send(res, 200, {
        ok: true,
        query,
        installedOnly: true,
        results: [],
        suppliers: extraStatuses,
        liveSuppliers: 0,
        message: installedApps.length
          ? 'Your installed apps have no keyword feed yet — open their product links in Import by URL.'
          : 'Install and authorize a supplier app to search only your apps.',
      })
      return
    }
  } else {
    targets = requested === 'all' || !isSupplier(requested)
      ? SUPPLIERS.map(item => item.id)
      : [requested]
  }

  const outcomes = await Promise.all(targets.map(id => searchSupplier(id, query)))

  /* The same strict relevance the dashboard applies governs the deployed search
     too: a supplier's keyword feed also carries sponsored and “related” rows, and
     one that belongs to neither the keyword nor its product family is dropped. */
  const results: SourcedProduct[] = []
  const seen = new Set<string>()
  for (const outcome of outcomes) {
    const matched = new Set(rankRows(outcome.results, query).map(item => item.id))
    for (const item of outcome.results) {
      if (!matched.has(item.id)) continue
      const dedupeKey = `${item.supplier}:${item.id}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      results.push(item)
    }
  }

  let statuses: SupplierStatus[] = [...outcomes.map(outcome => outcome.status), ...extraStatuses]
  let finalResults = results
  /** Live reads the fallback spent: 2 means the first pass came back empty. */
  let liveAttempts = 0

  /* A supplier adapter without its platform key answers with a quiet "catalog"
     status and no rows, which left this route empty for every keyword. The
     page-reading live search behind /api/live-search needs no key, so an empty
     adapter reply falls back to it: the keyword still comes back with products,
     and each row names the supplier page it was read from. */
  const liveNames: LiveSupplierName[] = (installedOnly
    ? targets.map(id => LIVE_NAMES[id])
    : targets.length === SUPPLIERS.length
      ? [...LIVE_SUPPLIER_NAMES]
      : targets.map(id => LIVE_NAMES[id])
  ).filter((name): name is LiveSupplierName => Boolean(name))

  if (results.length === 0 && liveNames.length > 0) {
    /* The page-reading fallback is what spends the deployment's reader allowance,
       so the per-user budget is charged here rather than for the adapter calls
       (which use the deployment's own API keys). A cached keyword answers without
       a read and is exempt, exactly as on /api/live-search. */
    const liveOptions = {
      q: query,
      supplier: liveNames.length === 1 ? liveNames[0] : ('all' as const),
    }
    if (!(await isCachedKeyword(liveOptions))) {
      const quota = await takeSearch(user.uid)
      if (!quota.allowed) {
        res.setHeader('Retry-After', String(quota.retryAfterSeconds))
        send(res, 429, {
          ok: false,
          query,
          installedOnly,
          rateLimited: true,
          error: quotaMessage(quota),
          retryAfterSeconds: quota.retryAfterSeconds,
          limit: quota.limit,
          results: [],
          suppliers: statuses,
        })
        return
      }
    }

    const allowed = new Set<LiveSupplierName>(liveNames)
    liveAttempts = 1
    let pass = await livePass(liveOptions, allowed, query)

    /* The free public reader intermittently drops every page of a keyword (the
       same keyword answers a moment later), which used to surface as “0 products”
       on this route. An empty first pass is read once more; an empty second pass
       is the real answer. The per-user budget above is charged once, not twice. */
    if (pass.relevant.length === 0) {
      liveAttempts = 2
      pass = await livePass(liveOptions, allowed, query)
    }

    if (pass.relevant.length > 0) {
      finalResults = pass.relevant
      statuses = [...pass.statuses, ...extraStatuses]
    } else {
      statuses = [...statuses, ...pass.statuses.filter(status => status.ok)]
    }
  }

  // Mandatory rule: total landed cost (item + shipping) ascending, every supplier
  // mixed together, so the absolute cheapest product is always first. A listing
  // whose supplier publishes no price is not a $0 product: it goes after every
  // priced row, because its cost can only be seen on the supplier page.
  const landed = (item: SourcedProduct) => Math.round((item.price + item.shipping) * 100) / 100
  const unpriced = (item: SourcedProduct) => (item.price > 0 ? 0 : 1)
  finalResults.sort((a, b) => unpriced(a) - unpriced(b) || landed(a) - landed(b))

  send(res, 200, {
    ok: true,
    query,
    installedOnly,
    results: finalResults.map(item => ({ ...item, priceTotal: landed(item) })),
    suppliers: statuses,
    ...(liveAttempts > 0 ? { liveAttempts } : {}),
    liveSuppliers: statuses.filter(status => status.mode === 'live' && status.results > 0).length,
  })
}
