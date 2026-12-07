/**
 * POST /api/live-search
 *
 * Body: { q: string, supplier?: 'AliExpress' | 'Alibaba' | 'Made-in-China' | 'all',
 *         trending?: boolean, stream?: boolean }
 *
 * The proxy behind the dashboard's live search. The browser can read one
 * AliExpress page per keyword and nothing at all from Made-in-China; this route
 * reads several pages, retries the reads the public reader drops, and adds the
 * suppliers that send no CORS headers. It only ever fetches supplier search
 * addresses built from the keyword — it is not a general URL fetcher.
 *
 * With `stream: true` the reply is newline-delimited JSON: one line per supplier
 * the moment its page lands, then a final `done` line. A seller sees the first
 * products in about a second instead of waiting for the slowest supplier, and a
 * cached keyword answers in a single line.
 *
 * Signed-in only, so the reader quota belongs to the deployment, not to an
 * anonymous caller.
 */
import { send, readBody } from './_http';
import { requireUser } from './_auth';
import { LIVE_SUPPLIER_NAMES } from './_liveParse';
import { runLiveSearch, runLiveSearchStream } from './_liveSearch';
const asSupplier = (value) => {
    if (typeof value !== 'string')
        return 'all';
    const match = LIVE_SUPPLIER_NAMES.find(name => name.toLowerCase() === value.toLowerCase());
    return match ?? 'all';
};
export default async function handler(req, res) {
    if (req.method !== 'POST' && req.method !== 'GET') {
        send(res, 405, { ok: false, error: 'Use POST or GET.' });
        return;
    }
    if (!(await requireUser(req, res)))
        return;
    const body = req.method === 'GET' ? {} : (readBody(req) ?? {});
    const query = String(body.q ?? (typeof req.query?.q === 'string' ? req.query.q : '') ?? '').trim();
    const supplier = asSupplier(body.supplier ?? (typeof req.query?.supplier === 'string' ? req.query.supplier : 'all'));
    const trending = body.trending === true || req.query?.trending === '1' || req.query?.trending === 'true';
    const stream = body.stream === true || req.query?.stream === '1';
    const options = { q: query, supplier, trending };
    if (!trending && query.length < 2) {
        send(res, 400, { ok: false, error: 'Enter at least two characters to search.' });
        return;
    }
    /* A runtime without writable responses gets the whole payload at once. */
    if (stream && typeof res.write === 'function') {
        res.status(200);
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();
        let open = true;
        const emit = (event) => {
            if (!open)
                return;
            try {
                res.write?.(`${JSON.stringify(event)}\n`);
            }
            catch {
                open = false;
            }
        };
        try {
            const payload = await runLiveSearchStream(options, event => emit(event));
            emit({ type: 'done', query, ...payload });
        }
        catch (error) {
            emit({
                type: 'error',
                error: error instanceof Error ? error.message : 'The supplier pages did not answer.',
            });
        }
        open = false;
        res.end();
        return;
    }
    try {
        const payload = await runLiveSearch(options);
        send(res, 200, { ok: true, query, ...payload });
    }
    catch (error) {
        send(res, 502, {
            ok: false,
            error: error instanceof Error ? error.message : 'The supplier pages did not answer.',
        });
    }
}
