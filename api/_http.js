/**
 * Minimal request/response helpers shared by the serverless functions.
 *
 * The files in `api/` are compiled by Vercel's Node runtime, not by the Vite
 * build, so they are kept dependency-free and only use `node:` built-ins.
 */
export function send(res, code, body) {
    res.status(code);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.json(body);
}
export function readBody(req) {
    if (!req.body)
        return null;
    if (typeof req.body === 'string') {
        try {
            return JSON.parse(req.body);
        }
        catch {
            return null;
        }
    }
    if (typeof req.body === 'object')
        return req.body;
    return null;
}
/** Rejects anything that is not a plain http(s) URL, so the fetcher cannot be used as an SSRF proxy. */
export function parseHttpUrl(raw) {
    if (!raw)
        return null;
    try {
        const url = new URL(String(raw).trim());
        if (url.protocol !== 'https:' && url.protocol !== 'http:')
            return null;
        return url;
    }
    catch {
        return null;
    }
}
export async function fetchWithTimeout(url, init = {}, ms = 9000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    }
    finally {
        clearTimeout(timer);
    }
}
/**
 * The route a `vercel.json` rewrite put in the query string, so several public
 * paths can be served by one serverless function (the Hobby plan allows 12 per
 * deployment). Falls back to reading it off the raw URL when `req.query` is not
 * parsed by the runtime.
 */
export function routeParam(req) {
    const fromQuery = req.query?.route;
    if (typeof fromQuery === 'string' && fromQuery)
        return fromQuery;
    if (Array.isArray(fromQuery) && fromQuery[0])
        return fromQuery[0];
    const raw = req.url ?? '';
    const index = raw.indexOf('?');
    if (index >= 0) {
        const value = new URLSearchParams(raw.slice(index + 1)).get('route');
        if (value)
            return value;
    }
    return '';
}
