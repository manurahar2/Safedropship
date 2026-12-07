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
 */
import { send, readBody } from './_http';
import { requireUser } from './_auth';
import { listDocuments } from './_firestore';
import { appMeta } from './_supplierApps';
import { SUPPLIERS, searchSupplier, } from './_suppliers';
import { rankRows } from '../src/premium/relevance';
const isSupplier = (value) => typeof value === 'string' && SUPPLIERS.some(item => item.id === value);
export default async function handler(req, res) {
    if (req.method !== 'POST' && req.method !== 'GET') {
        send(res, 405, { ok: false, error: 'Use POST or GET.' });
        return;
    }
    const user = await requireUser(req, res);
    if (!user)
        return;
    const body = req.method === 'GET' ? {} : (readBody(req) ?? {});
    const queryParam = typeof req.query?.q === 'string' ? req.query.q : undefined;
    const supplierParam = typeof req.query?.supplier === 'string' ? req.query.supplier : undefined;
    const installedParam = req.query?.installedOnly;
    const query = String(body.q ?? queryParam ?? '').trim();
    const requested = body.supplier ?? supplierParam ?? 'all';
    const installedOnly = body.installedOnly === true || installedParam === 'true' || installedParam === '1';
    if (query.length < 2) {
        send(res, 400, { ok: false, error: 'Enter at least two characters to search.' });
        return;
    }
    const installedApps = installedOnly
        ? (await listDocuments(`users/${user.uid}/installed_apps`, 60))
            .filter(entry => entry.data.status === 'authorized')
        : [];
    // Each installed app maps onto the sourcing adapter that can answer for it.
    const feedTargets = [];
    const extraStatuses = [];
    for (const entry of installedApps) {
        const meta = appMeta(entry.id);
        const feed = meta?.feed;
        if (feed && !feedTargets.includes(feed))
            feedTargets.push(feed);
        if (!feed) {
            extraStatuses.push({
                id: entry.id,
                label: meta?.name ?? entry.id,
                ok: false,
                mode: 'catalog',
                message: `${meta?.name ?? entry.id} has no public keyword API — use Import by URL for its links.`,
                results: 0,
            });
        }
    }
    let targets;
    if (installedOnly) {
        targets = feedTargets;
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
            });
            return;
        }
    }
    else {
        targets = requested === 'all' || !isSupplier(requested)
            ? SUPPLIERS.map(item => item.id)
            : [requested];
    }
    const outcomes = await Promise.all(targets.map(id => searchSupplier(id, query)));
    /* The same strict relevance the dashboard applies governs the deployed search
       too: a supplier's keyword feed also carries sponsored and “related” rows, and
       one that belongs to neither the keyword nor its product family is dropped. */
    const results = [];
    const seen = new Set();
    for (const outcome of outcomes) {
        const matched = new Set(rankRows(outcome.results, query).map(item => item.id));
        for (const item of outcome.results) {
            if (!matched.has(item.id))
                continue;
            const dedupeKey = `${item.supplier}:${item.id}`;
            if (seen.has(dedupeKey))
                continue;
            seen.add(dedupeKey);
            results.push(item);
        }
    }
    const statuses = [...outcomes.map(outcome => outcome.status), ...extraStatuses];
    // Mandatory rule: total landed cost (item + shipping) ascending, every supplier
    // mixed together, so the absolute cheapest product is always first.
    const landed = (item) => Math.round((item.price + item.shipping) * 100) / 100;
    results.sort((a, b) => landed(a) - landed(b));
    send(res, 200, {
        ok: true,
        query,
        installedOnly,
        results: results.map(item => ({ ...item, priceTotal: landed(item) })),
        suppliers: statuses,
        liveSuppliers: statuses.filter(status => status.mode === 'live' && status.results > 0).length,
    });
}
