/**
 * Server-side authentication for every /api route.
 *
 * The browser sends its Firebase ID token as `Authorization: Bearer <token>`.
 * This module verifies the RS256 signature against Google's published secure-token
 * certificates, checks issuer/audience/expiry, and only then trusts the uid and
 * email. Admin routes additionally require the verified email to equal
 * `ADMIN_EMAIL` — a client-side role flag is never accepted.
 */
import { createVerify } from 'node:crypto';
import { fetchWithTimeout, send } from './_http';
import { getDocument, projectId } from './_firestore';
const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certCache = { certs: {}, expiresAt: 0 };
async function certificates() {
    if (Date.now() < certCache.expiresAt && Object.keys(certCache.certs).length)
        return certCache.certs;
    const response = await fetchWithTimeout(CERTS_URL, { headers: { Accept: 'application/json' } }, 8000);
    if (!response.ok)
        return certCache.certs;
    const certs = (await response.json());
    const maxAge = Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1] ?? 3600);
    certCache = { certs, expiresAt: Date.now() + Math.max(60, maxAge - 60) * 1000 };
    return certs;
}
const decodePart = (part) => JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
/** Verifies the bearer token and returns the caller, or null. */
export async function verifyRequestUser(req) {
    const header = req.headers.authorization;
    const raw = Array.isArray(header) ? header[0] : header;
    const token = typeof raw === 'string' && raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
    if (!token)
        return null;
    const parts = token.split('.');
    if (parts.length !== 3)
        return null;
    try {
        const headerPayload = decodePart(parts[0]);
        if (headerPayload.alg !== 'RS256' || !headerPayload.kid)
            return null;
        const certs = await certificates();
        const cert = certs[headerPayload.kid];
        if (!cert)
            return null;
        const verifier = createVerify('RSA-SHA256');
        verifier.update(`${parts[0]}.${parts[1]}`);
        verifier.end();
        if (!verifier.verify(cert, Buffer.from(parts[2].replace(/-/g, '+').replace(/_/g, '/'), 'base64')))
            return null;
        const claims = decodePart(parts[1]);
        const project = projectId();
        if (claims.aud !== project)
            return null;
        if (claims.iss !== `https://securetoken.google.com/${project}`)
            return null;
        if (!claims.exp || claims.exp * 1000 < Date.now())
            return null;
        const uid = claims.sub || claims.user_id;
        if (!uid)
            return null;
        const profile = await getDocument(`users/${uid}`);
        if (profile?.isBlocked === true)
            return null;
        return {
            uid,
            email: String(claims.email ?? profile?.email ?? '').toLowerCase(),
            emailVerified: claims.email_verified === true,
            provider: claims.firebase?.sign_in_provider ?? 'password',
        };
    }
    catch {
        return null;
    }
}
/** 401 unless a valid, unblocked caller is present. */
export async function requireUser(req, res) {
    const user = await verifyRequestUser(req);
    if (!user) {
        send(res, 401, { ok: false, error: 'Sign in again — your session is invalid or this account is suspended.' });
        return null;
    }
    return user;
}
export function adminEmail() {
    return (process.env.ADMIN_EMAIL?.trim() ?? '').toLowerCase();
}
export function isAdminEmail(email) {
    const owner = adminEmail();
    return Boolean(owner) && email.toLowerCase() === owner;
}
/** 401/403 unless the verified caller is the owner account. */
export async function requireAdmin(req, res) {
    const user = await requireUser(req, res);
    if (!user)
        return null;
    if (!isAdminEmail(user.email)) {
        send(res, 403, { ok: false, error: 'Owner access only.' });
        return null;
    }
    return user;
}
