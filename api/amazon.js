/**
 * Amazon API — one serverless function for every /api/amazon/* route.
 *
 * Vercel's Hobby plan allows 12 functions per deployment, so all four routes
 * share this file and `vercel.json` maps /api/amazon/<route> onto
 * /api/amazon?route=<route>. The callback URL stays identical, so the redirect
 * URI registered with Amazon Seller Central keeps working.
 *
 *  connect    — POST { origin, marketplace } → Amazon's consent URL
 *  callback   — GET ?spapi_oauth_code&selling_partner_id&state → stores the token
 *  push       — POST { marketplace, items } → submits a JSON_LISTINGS_FEED
 *  feed       — GET ?marketplace&feedId → that feed's processing report
 */
import { readBody, routeParam, send } from './_http';
import { requireUser } from './_auth';
import { signState, verifyState } from './_state';
import { firestoreAdminConfigured, getDocument, writeUserDocument } from './_firestore';
import { appId, feedStatus, lwaAccessToken, lwaClientId, lwaClientSecret, MARKETPLACES, marketplaceOf, submitListingsFeed, } from './_amazon';
/**
 * POST /api/amazon/connect
 *
 * POST { origin, marketplace } → { ok: true, url }
 *
 * The caller is verified server-side, so the uid inside the signed OAuth `state`
 * is the authenticated account — never a value the browser chooses. The Amazon
 * app id lives only in this deployment's environment, so the customer never
 * types an API key, a client secret or a password.
 */
async function connect(req, res) {
    if (req.method !== 'POST') {
        send(res, 405, { ok: false, error: 'Use POST.' });
        return;
    }
    const user = await requireUser(req, res);
    if (!user)
        return;
    const body = readBody(req) ?? {};
    const origin = String(body.origin ?? '').trim();
    const marketplace = marketplaceOf(body.marketplace);
    if (!/^https?:\/\/[^/]+$/.test(origin)) {
        send(res, 400, { ok: false, error: 'A valid app origin is required.' });
        return;
    }
    const applicationId = appId();
    if (!applicationId) {
        send(res, 503, {
            ok: false,
            error: 'Amazon connection is not switched on for this deployment yet.',
            code: 'not_configured',
        });
        return;
    }
    const consent = new URL('https://sellercentral.amazon.com/apps/authorize/consent');
    consent.searchParams.set('application_id', applicationId);
    consent.searchParams.set('state', signState({ uid: user.uid, origin, marketplace }));
    consent.searchParams.set('version', 'beta');
    send(res, 200, { ok: true, url: consent.toString() });
}
const queryString = (value) => typeof value === 'string' ? value.trim() : '';
function redirect(res, location) {
    res.status(302);
    res.setHeader('Location', location);
    res.setHeader('Cache-Control', 'no-store');
    res.end();
}
function callbackUrl(req) {
    const configured = process.env.AMAZON_SPAPI_REDIRECT_URI?.trim() || process.env.AMAZON_REDIRECT_URI?.trim();
    if (configured)
        return configured;
    const host = queryString(req.headers['x-forwarded-host']) || queryString(req.headers.host);
    const proto = queryString(req.headers['x-forwarded-proto']) || 'https';
    return host ? `${proto}://${host}/api/amazon/callback` : '';
}
/**
 * GET /api/amazon/callback?spapi_oauth_code=...&selling_partner_id=...&state=...
 *
 * Amazon redirects here after the seller approves the app. The authorization code
 * is exchanged server-side with this deployment's LWA client id + secret, and the
 * resulting refresh token is written straight to `users/{uid}/connections/amazon`
 * through the Firestore REST API. The customer never sees a token, a key or a form.
 */
async function callback(req, res) {
    const state = verifyState(req.query?.state);
    if (!state) {
        res.status(400);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('This Amazon connection link expired. Go back to SafeDropship and press Connect Amazon again.');
        return;
    }
    const origin = state.origin;
    const failure = queryString(req.query?.error_description) || queryString(req.query?.error);
    if (failure) {
        redirect(res, `${origin}/dashboard?amazon=declined`);
        return;
    }
    const code = queryString(req.query?.spapi_oauth_code) || queryString(req.query?.code);
    const sellingPartnerId = queryString(req.query?.selling_partner_id);
    const marketplace = marketplaceOf(state.marketplace);
    const clientId = lwaClientId();
    const clientSecret = lwaClientSecret();
    if (!code) {
        redirect(res, `${origin}/dashboard?amazon=incomplete`);
        return;
    }
    if (!clientId || !clientSecret) {
        redirect(res, `${origin}/dashboard?amazon=unavailable`);
        return;
    }
    if (!firestoreAdminConfigured()) {
        redirect(res, `${origin}/dashboard?amazon=storage-unavailable`);
        return;
    }
    try {
        const response = await fetch('https://api.amazon.com/auth/o2/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
            body: new URLSearchParams({
                grant_type: 'authorization_code',
                code,
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: callbackUrl(req),
            }),
        });
        const payload = (await response.json().catch(() => null));
        if (!response.ok || !payload?.refresh_token) {
            redirect(res, `${origin}/dashboard?amazon=exchange-failed`);
            return;
        }
        const store = MARKETPLACES[marketplace];
        const saved = await writeUserDocument(state.uid, 'connections', `amazon-${marketplace}`, {
            appId: `amazon-${marketplace}`,
            name: store.name,
            kind: 'store',
            account: sellingPartnerId || `${store.name} seller`,
            region: store.region,
            storefront: store.name,
            marketplace: marketplace.toUpperCase(),
            sellingPartnerId,
            status: 'Connected',
            method: 'oauth',
            connectedAt: new Date().toISOString(),
            refreshToken: payload.refresh_token,
        });
        const query = `marketplace=${marketplace}&selling_partner_id=${encodeURIComponent(sellingPartnerId)}`;
        redirect(res, `${origin}/dashboard?amazon=${saved ? 'connected' : 'save-failed'}&${query}`);
    }
    catch {
        redirect(res, `${origin}/dashboard?amazon=exchange-failed`);
    }
}
/** Reads this seller's stored Amazon connection for one marketplace. */
async function connectionFor(uid, marketplace) {
    const document = await getDocument(`users/${uid}/connections/amazon-${marketplace}`);
    const refreshToken = typeof document?.refreshToken === 'string' ? document.refreshToken : '';
    const sellerId = typeof document?.sellingPartnerId === 'string' ? document.sellingPartnerId : '';
    return { refreshToken, sellerId };
}
/** A product is only pushed when the fields Amazon requires are real values. */
function cleanItems(input) {
    if (!Array.isArray(input))
        return [];
    const clean = [];
    for (const entry of input) {
        const item = entry;
        const price = Number(item.price);
        const sku = typeof item.sku === 'string' ? item.sku.trim().slice(0, 40) : '';
        const title = typeof item.title === 'string' ? item.title.trim().slice(0, 200) : '';
        if (!sku || !title || !Number.isFinite(price) || price <= 0)
            continue;
        clean.push({
            id: typeof item.id === 'string' ? item.id : sku,
            sku,
            title,
            description: typeof item.description === 'string' ? item.description.slice(0, 2000) : '',
            price,
            quantity: Number.isFinite(Number(item.quantity)) ? Math.max(0, Math.floor(Number(item.quantity))) : 1,
            asin: typeof item.asin === 'string' ? item.asin : undefined,
            productType: typeof item.productType === 'string' ? item.productType : undefined,
        });
    }
    return clean;
}
/**
 * POST /api/amazon/push
 *
 * POST { marketplace, items: [{ id, sku, title, description, price, quantity, asin? }] }
 *
 * Submits one JSON_LISTINGS_FEED for the store this account actually authorized,
 * waits briefly for Amazon's processing report, and answers with the feed id, the
 * processing status and every issue Amazon raised — per SKU. A feed still being
 * processed is answered as `submitted`, and `GET /api/amazon/feed` polls it.
 *
 * Nothing here asks the customer for a key: the refresh token was written by the
 * callback and is read from Firestore, never sent to the browser.
 */
async function push(req, res) {
    if (req.method !== 'POST') {
        send(res, 405, { ok: false, error: 'Use POST.' });
        return;
    }
    const user = await requireUser(req, res);
    if (!user)
        return;
    const body = readBody(req) ?? {};
    const marketplace = marketplaceOf(body.marketplace);
    const items = cleanItems(body.items);
    if (items.length === 0) {
        send(res, 400, {
            ok: false,
            code: 'invalid_items',
            error: 'Send at least one product with a SKU, a title and a price above zero.',
        });
        return;
    }
    if (items.length > 50) {
        send(res, 400, { ok: false, code: 'too_many_items', error: 'Push at most 50 products per feed.' });
        return;
    }
    if (!lwaClientId() || !lwaClientSecret()) {
        send(res, 503, {
            ok: false,
            code: 'not_configured',
            error: 'Amazon listing push needs this deployment’s Amazon app credentials (AMAZON_SPAPI_CLIENT_ID / AMAZON_SPAPI_CLIENT_SECRET).',
        });
        return;
    }
    if (!firestoreAdminConfigured()) {
        send(res, 503, {
            ok: false,
            code: 'storage-unavailable',
            error: 'The server cannot read the stored Amazon connection yet (FIREBASE_SERVICE_ACCOUNT_JSON is not set).',
        });
        return;
    }
    const { refreshToken, sellerId } = await connectionFor(user.uid, marketplace);
    if (!refreshToken || !sellerId) {
        send(res, 409, {
            ok: false,
            code: 'not_connected',
            error: `Connect ${MARKETPLACES[marketplace].name} first — no authorized Amazon store is stored for this account.`,
        });
        return;
    }
    const accessToken = await lwaAccessToken(refreshToken);
    if (!accessToken) {
        send(res, 502, {
            ok: false,
            code: 'token-failed',
            error: 'Amazon refused the store token. Re-authorize the store, then push again.',
        });
        return;
    }
    const submitted = await submitListingsFeed({ accessToken, marketplace, sellerId, items });
    if (!submitted.ok) {
        send(res, 502, { ok: false, code: 'feed-failed', error: submitted.error });
        return;
    }
    /* Amazon usually finishes a small feed inside ten seconds, so the answer can
       carry the real per-SKU result; a slow feed is answered as submitted and the
       browser polls /api/amazon/feed instead. */
    const deadline = Date.now() + 12_000;
    let status = await feedStatus({ accessToken, marketplace, feedId: submitted.feedId });
    while (status.ok
        && (status.processingStatus === 'IN_QUEUE' || status.processingStatus === 'IN_PROGRESS')
        && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 2000));
        status = await feedStatus({ accessToken, marketplace, feedId: submitted.feedId });
    }
    if (!status.ok) {
        send(res, 200, {
            ok: true,
            feedId: submitted.feedId,
            processingStatus: 'IN_QUEUE',
            issues: [],
            error: status.error,
        });
        return;
    }
    send(res, 200, {
        ok: true,
        feedId: status.feedId,
        processingStatus: status.processingStatus,
        issues: status.issues,
        skus: items.map(item => item.sku),
    });
}
/**
 * GET /api/amazon/feed?marketplace=us&feedId=...
 *
 * The processing report for a feed this account submitted. A seller can only read
 * their own feed: the connection is looked up by the verified uid, not by a value
 * from the URL.
 */
async function feed(req, res) {
    if (req.method !== 'GET' && req.method !== 'POST') {
        send(res, 405, { ok: false, error: 'Use GET.' });
        return;
    }
    const user = await requireUser(req, res);
    if (!user)
        return;
    const body = readBody(req) ?? {};
    const marketplace = marketplaceOf(body.marketplace ?? queryString(req.query?.marketplace));
    const feedId = String(body.feedId ?? queryString(req.query?.feedId) ?? '').trim();
    if (!/^[A-Za-z0-9]{6,128}$/.test(feedId)) {
        send(res, 400, { ok: false, error: 'A valid Amazon feed id is required.' });
        return;
    }
    if (!lwaClientId() || !lwaClientSecret()) {
        send(res, 503, { ok: false, code: 'not_configured', error: 'Amazon is not configured on this deployment.' });
        return;
    }
    const { refreshToken } = await connectionFor(user.uid, marketplace);
    if (!refreshToken) {
        send(res, 409, { ok: false, code: 'not_connected', error: 'Connect the Amazon store first.' });
        return;
    }
    const accessToken = await lwaAccessToken(refreshToken);
    if (!accessToken) {
        send(res, 502, { ok: false, code: 'token-failed', error: 'Amazon refused the store token.' });
        return;
    }
    const status = await feedStatus({ accessToken, marketplace, feedId });
    if (!status.ok) {
        send(res, 502, { ok: false, error: status.error });
        return;
    }
    send(res, 200, { ok: true, feedId: status.feedId, processingStatus: status.processingStatus, issues: status.issues });
}
const ROUTES = {
    connect,
    callback,
    push,
    feed,
};
export default async function handler(req, res) {
    const route = ROUTES[routeParam(req)];
    if (!route) {
        send(res, 404, { ok: false, error: 'Unknown Amazon route.' });
        return;
    }
    await route(req, res);
}
