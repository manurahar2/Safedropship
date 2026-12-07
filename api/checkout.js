/**
 * POST /api/checkout — { plan: 'starter' | 'pro', provider: 'stripe' | 'paypal' | 'razorpay' }
 *
 * Creates a hosted checkout session with whichever processor this deployment has
 * keys for. When no processor is configured the route answers `sandbox: true` so
 * the app can activate the plan without a charge and say so plainly — it never
 * pretends a payment was taken.
 */
import { send, readBody } from './_http';
import { requireUser } from './_auth';
import { signGrant } from './subscription';
const PRICES = {
    starter: { label: 'SafeDropship Starter', amount: 29, currency: 'USD' },
    pro: { label: 'SafeDropship Pro', amount: 79, currency: 'USD' },
};
const env = (name) => process.env[name]?.trim() || '';
function originOf(req) {
    const configured = env('APP_ORIGIN');
    if (/^https?:\/\/[^/]+$/.test(configured))
        return configured;
    const host = typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host']
        : typeof req.headers.host === 'string' ? req.headers.host : '';
    const proto = typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'] : 'https';
    return host ? `${proto}://${host}` : '';
}
export default async function handler(req, res) {
    if (req.method !== 'POST') {
        send(res, 405, { ok: false, error: 'Use POST.' });
        return;
    }
    const user = await requireUser(req, res);
    if (!user)
        return;
    const body = readBody(req) ?? {};
    const plan = String(body.plan ?? '').trim();
    const provider = String(body.provider ?? '').trim();
    if (!PRICES[plan]) {
        send(res, 400, { ok: false, error: 'Choose the Starter or Pro plan.' });
        return;
    }
    const origin = originOf(req);
    const price = PRICES[plan];
    try {
        if (provider === 'stripe' && env('STRIPE_SECRET_KEY')) {
            const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`,
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                body: new URLSearchParams({
                    mode: 'subscription',
                    'line_items[0][price_data][currency]': price.currency.toLowerCase(),
                    'line_items[0][price_data][unit_amount]': String(price.amount * 100),
                    'line_items[0][price_data][recurring][interval]': 'month',
                    'line_items[0][price_data][product_data][name]': price.label,
                    'line_items[0][quantity]': '1',
                    success_url: `${origin}/subscribe?checkout=success&plan=${plan}&provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
                    cancel_url: `${origin}/subscribe?checkout=cancelled`,
                    allow_promotion_codes: 'true',
                }),
            });
            const payload = (await response.json().catch(() => null));
            if (!response.ok || !payload?.url) {
                send(res, 502, { ok: false, error: payload?.error?.message || 'Stripe could not create the session.' });
                return;
            }
            send(res, 200, { ok: true, url: payload.url, sandbox: false });
            return;
        }
        if (provider === 'paypal' && env('PAYPAL_CLIENT_ID') && env('PAYPAL_CLIENT_SECRET')) {
            const base = env('PAYPAL_MODE') === 'live'
                ? 'https://api-m.paypal.com'
                : 'https://api-m.sandbox.paypal.com';
            const auth = Buffer.from(`${env('PAYPAL_CLIENT_ID')}:${env('PAYPAL_CLIENT_SECRET')}`).toString('base64');
            const tokenResponse = await fetch(`${base}/v1/oauth2/token`, {
                method: 'POST',
                headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
                body: 'grant_type=client_credentials',
            });
            const tokenPayload = (await tokenResponse.json().catch(() => null));
            if (!tokenPayload?.access_token) {
                send(res, 502, { ok: false, error: 'PayPal rejected the deployment credentials.' });
                return;
            }
            const orderResponse = await fetch(`${base}/v2/checkout/orders`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${tokenPayload.access_token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    intent: 'CAPTURE',
                    purchase_units: [{ description: price.label, amount: { currency_code: price.currency, value: price.amount.toFixed(2) } }],
                    application_context: {
                        return_url: `${origin}/subscribe?checkout=success&plan=${plan}&provider=paypal`,
                        cancel_url: `${origin}/subscribe?checkout=cancelled`,
                    },
                }),
            });
            const order = (await orderResponse.json().catch(() => null));
            const approve = order?.links?.find(link => link.rel === 'approve')?.href;
            if (!orderResponse.ok || !approve) {
                send(res, 502, { ok: false, error: 'PayPal could not create the order.' });
                return;
            }
            send(res, 200, { ok: true, url: approve, sandbox: false });
            return;
        }
        if (provider === 'razorpay' && env('RAZORPAY_KEY_ID') && env('RAZORPAY_KEY_SECRET')) {
            const auth = Buffer.from(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`).toString('base64');
            const response = await fetch('https://api.razorpay.com/v1/payment_links', {
                method: 'POST',
                headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    amount: price.amount * 100,
                    currency: 'INR',
                    description: price.label,
                    callback_url: `${origin}/subscribe?checkout=success&plan=${plan}&provider=razorpay`,
                    callback_method: 'get',
                }),
            });
            const payload = (await response.json().catch(() => null));
            if (!response.ok || !payload?.short_url) {
                send(res, 502, { ok: false, error: 'Razorpay could not create the payment link.' });
                return;
            }
            send(res, 200, { ok: true, url: payload.short_url, sandbox: false });
            return;
        }
        // No processor configured for this deployment yet: hand back a short-lived
        // signed grant so the activation route can verify this checkout attempt.
        send(res, 200, {
            ok: true,
            sandbox: true,
            grant: signGrant(user.uid, plan),
        });
    }
    catch {
        send(res, 502, { ok: false, error: 'The payment provider could not be reached. Try again.' });
    }
}
