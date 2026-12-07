/**
 * Tamper-proof OAuth `state` for the Amazon handshake.
 *
 * The customer never supplies anything: the app sends its Firebase uid and its
 * own origin to /api/amazon/connect, which signs them. The callback refuses any
 * state that is not signed with this deployment's secret or is older than 15
 * minutes, so a callback URL cannot be replayed against another account.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
const secret = () => process.env.AMAZON_STATE_SECRET?.trim()
    || process.env.AMAZON_LWA_CLIENT_SECRET?.trim()
    || process.env.FIREBASE_SERVICE_ACCOUNT?.slice(-32)
    || 'safedropship-oauth-state';
const encode = (value) => Buffer.from(value)
    .toString('base64')
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
const decode = (value) => Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
export function signState(input) {
    const payload = { ...input, issuedAt: Date.now() };
    const body = encode(JSON.stringify(payload));
    const mac = encode(createHmac('sha256', secret()).update(body).digest());
    return `${body}.${mac}`;
}
export function verifyState(raw) {
    if (typeof raw !== 'string' || !raw.includes('.'))
        return null;
    const [body, mac] = raw.split('.');
    if (!body || !mac)
        return null;
    const expected = encode(createHmac('sha256', secret()).update(body).digest());
    const given = Buffer.from(mac);
    const want = Buffer.from(expected);
    if (given.length !== want.length || !timingSafeEqual(given, want))
        return null;
    try {
        const parsed = JSON.parse(decode(body));
        if (!parsed?.uid || !parsed?.origin)
            return null;
        if (!Number.isFinite(parsed.issuedAt) || Date.now() - parsed.issuedAt > 15 * 60_000)
            return null;
        if (!/^https?:\/\/[^/]+$/.test(parsed.origin))
            return null;
        if (parsed.marketplace !== undefined && !/^[a-z]{2}$/.test(parsed.marketplace))
            return null;
        return parsed;
    }
    catch {
        return null;
    }
}
