/**
 * Supplier authorization API — one serverless function for the three
 * /api/suppliers/oauth/* routes.
 *
 * Vercel's Hobby plan allows 12 functions per deployment, so the routes share
 * this file and `vercel.json` maps /api/suppliers/oauth/<route> onto
 * /api/suppliers?route=<route>. The callback URL is unchanged, so the redirect
 * URI registered with each supplier keeps working.
 *
 *  start    — GET  ?supplier&origin → consent URL, or the guided sign-in bridge
 *  complete — POST { supplier, account? } → records the customer's confirmation
 *  callback — GET  ?supplier&code&state → verifies the code, records status
 *
 * No route ever stores a supplier credential: only the authorization status and
 * the account label.
 */
import { readBody, routeParam, send } from './_http';
import { requireUser } from './_auth';
import { appMeta, callbackUrl, oauthCredentials, saveAuthorizedApp, signSupplierState, supplierApp, verifySupplierState, } from './_supplierApps';
/**
 * GET /api/suppliers/oauth/start?supplier=<id>&origin=<app origin>
 *
 * The caller is authenticated with a Firebase ID token; the signed `state`
 * carries their uid, so the callback can only ever finish an authorization for
 * the account that started it.
 */
async function start(req, res) {
    if (req.method !== 'GET') {
        send(res, 405, { ok: false, error: 'Use GET.' });
        return;
    }
    const user = await requireUser(req, res);
    if (!user)
        return;
    const supplierId = String(req.query?.supplier ?? '').trim();
    const meta = appMeta(supplierId);
    if (!meta) {
        send(res, 400, { ok: false, error: 'That supplier app is not available.' });
        return;
    }
    const app = supplierApp(supplierId);
    const suppliedOrigin = String(req.query?.origin ?? '').trim();
    const origin = /^https?:\/\/[^/]+$/.test(suppliedOrigin)
        ? suppliedOrigin
        : (process.env.APP_ORIGIN?.trim() || process.env.VERCEL_URL?.trim() ? (process.env.APP_ORIGIN?.trim() || `https://${process.env.VERCEL_URL?.trim()}`) : '');
    if (!/^https?:\/\/[^/]+$/.test(origin)) {
        send(res, 400, { ok: false, error: 'A valid app origin is required to authorize a supplier.' });
        return;
    }
    const credentials = app ? oauthCredentials(app) : null;
    if (app && credentials) {
        const url = new URL(app.authorizeUrl);
        url.searchParams.set('client_id', credentials.clientId);
        url.searchParams.set('redirect_uri', callbackUrl(app, origin));
        url.searchParams.set('response_type', 'code');
        url.searchParams.set('scope', app.scope);
        url.searchParams.set('state', signSupplierState({ uid: user.uid, supplier: app.id, origin }));
        send(res, 200, { ok: true, mode: 'oauth', url: url.toString() });
        return;
    }
    send(res, 200, {
        ok: true,
        mode: 'bridge',
        loginUrl: meta.loginUrl,
        name: meta.name,
        reason: app ? 'oauth_not_configured' : 'no_public_api',
    });
}
/**
 * POST /api/suppliers/oauth/complete — { supplier, account? }
 *
 * The customer signed in on the supplier's own page (opened by the bridge,
 * optionally assisted by the SafeDropship extension) and pressed
 * "Confirm & Authorize". The server records that authorization against the
 * verified account. This route stores no credential.
 */
async function complete(req, res) {
    if (req.method !== 'POST') {
        send(res, 405, { ok: false, error: 'Use POST.' });
        return;
    }
    const user = await requireUser(req, res);
    if (!user)
        return;
    const body = readBody(req) ?? {};
    const supplierId = String(body.supplier ?? '').trim();
    const meta = appMeta(supplierId);
    if (!meta) {
        send(res, 400, { ok: false, error: 'That supplier app is not available.' });
        return;
    }
    const account = String(body.account ?? '').trim().slice(0, 80);
    const saved = await saveAuthorizedApp(user.uid, supplierId, {
        method: 'guided',
        account: account || 'Supplier account',
    });
    if (!saved) {
        send(res, 503, { ok: false, error: 'Authorization could not be recorded on this deployment yet.' });
        return;
    }
    send(res, 200, {
        ok: true,
        supplier: supplierId,
        status: 'authorized',
        authorizedAt: new Date().toISOString(),
    });
}
const redirect = (res, target) => {
    res.status(302);
    res.setHeader('Location', target);
    res.setHeader('Cache-Control', 'no-store');
    res.end();
};
/**
 * GET /api/suppliers/oauth/callback?supplier=<id>&code=<code>&state=<signed>
 *
 * Finishes a supplier consent flow. The state signature binds the callback to the
 * account that started it, so a pasted callback URL cannot authorize somebody
 * else's supplier. Only the authorization status is written — never a token.
 */
async function callback(req, res) {
    if (req.method !== 'GET') {
        send(res, 405, { ok: false, error: 'Use GET.' });
        return;
    }
    const state = verifySupplierState(req.query?.state);
    if (!state) {
        send(res, 400, { ok: false, error: 'That authorization link is invalid or has expired. Start again.' });
        return;
    }
    const supplierId = String(req.query?.supplier ?? '');
    if (supplierId !== state.supplier) {
        send(res, 400, { ok: false, error: 'That authorization link belongs to another supplier.' });
        return;
    }
    const app = supplierApp(supplierId);
    if (!app) {
        redirect(res, `${state.origin}/my-installed-apps?authorization=unsupported`);
        return;
    }
    const code = String(req.query?.code ?? '').trim();
    if (!code) {
        redirect(res, `${state.origin}/my-installed-apps?authorization=declined`);
        return;
    }
    const credentials = oauthCredentials(app);
    if (!credentials) {
        redirect(res, `${state.origin}/my-installed-apps?authorization=unavailable`);
        return;
    }
    // Prove the code with the supplier before unlocking anything.
    try {
        const body = new URLSearchParams({
            grant_type: 'authorization_code',
            code,
            client_id: credentials.clientId,
            client_secret: credentials.clientSecret,
            redirect_uri: `${state.origin.replace(/\/$/, '')}/api/suppliers/oauth/callback?supplier=${app.id}`,
        });
        const response = await fetch(app.tokenUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
            body,
        });
        if (!response.ok) {
            redirect(res, `${state.origin}/my-installed-apps?authorization=exchange-failed`);
            return;
        }
    }
    catch {
        redirect(res, `${state.origin}/my-installed-apps?authorization=exchange-failed`);
        return;
    }
    const saved = await saveAuthorizedApp(state.uid, app.id, { method: 'oauth' });
    redirect(res, `${state.origin}/my-installed-apps?${saved ? `authorized=${encodeURIComponent(app.id)}` : 'authorization=save-failed'}`);
}
const ROUTES = {
    start,
    complete,
    callback,
};
export default async function handler(req, res) {
    const route = ROUTES[routeParam(req)];
    if (!route) {
        send(res, 404, { ok: false, error: 'Unknown supplier authorization route.' });
        return;
    }
    await route(req, res);
}
