/**
 * Server-side Firestore + Identity Platform access without an SDK.
 *
 * A service-account JSON (`FIREBASE_SERVICE_ACCOUNT_JSON`, raw or base64) mints
 * Google access tokens; every helper here is server-only. Firestore is reached
 * through the REST API, so no secret ever needs to exist in the browser bundle.
 */
import { createSign } from 'node:crypto';
const b64url = (value) => Buffer.from(value)
    .toString('base64')
    .replace(/=+$/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
function readServiceAccount() {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
    if (!raw)
        return null;
    try {
        const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
        const parsed = JSON.parse(json);
        if (!parsed.client_email || !parsed.private_key || !parsed.project_id)
            return null;
        return {
            client_email: parsed.client_email,
            private_key: parsed.private_key.replace(/\\n/g, '\n'),
            project_id: parsed.project_id,
        };
    }
    catch {
        return null;
    }
}
export function projectId() {
    return readServiceAccount()?.project_id || process.env.FIREBASE_PROJECT_ID?.trim() || 'safedropship';
}
export function firestoreAdminConfigured() {
    return readServiceAccount() !== null;
}
const tokenCache = new Map();
async function accessToken(scope) {
    const cached = tokenCache.get(scope);
    if (cached && cached.expiresAt > Date.now() + 60_000)
        return cached.token;
    const account = readServiceAccount();
    if (!account)
        return null;
    const issuedAt = Math.floor(Date.now() / 1000);
    const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claim = b64url(JSON.stringify({
        iss: account.client_email,
        scope,
        aud: 'https://oauth2.googleapis.com/token',
        iat: issuedAt,
        exp: issuedAt + 3600,
    }));
    const signer = createSign('RSA-SHA256');
    signer.update(`${header}.${claim}`);
    signer.end();
    const assertion = `${header}.${claim}.${b64url(signer.sign(account.private_key))}`;
    const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion,
        }),
    });
    if (!response.ok)
        return null;
    const payload = (await response.json());
    if (!payload.access_token)
        return null;
    tokenCache.set(scope, {
        token: payload.access_token,
        expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000,
    });
    return payload.access_token;
}
export async function datastoreToken() {
    return accessToken('https://www.googleapis.com/auth/datastore');
}
export async function identityToken() {
    return accessToken('https://www.googleapis.com/auth/cloud-platform');
}
/* --------------------------------------------------------- value encoding */
function encodeValue(value) {
    if (typeof value === 'boolean')
        return { booleanValue: value };
    if (typeof value === 'number') {
        return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
    }
    return { stringValue: String(value) };
}
function decodeValue(value) {
    if (!value)
        return null;
    if ('stringValue' in value)
        return value.stringValue;
    if ('booleanValue' in value)
        return value.booleanValue;
    if ('integerValue' in value)
        return Number(value.integerValue);
    if ('doubleValue' in value)
        return Number(value.doubleValue);
    if ('timestampValue' in value)
        return value.timestampValue;
    if ('mapValue' in value) {
        const map = value.mapValue;
        return decodeFields(map.fields ?? {});
    }
    if ('arrayValue' in value) {
        const list = value.arrayValue;
        return (list.values ?? []).map(decodeValue);
    }
    return null;
}
export function decodeFields(fields) {
    const result = {};
    for (const [key, value] of Object.entries(fields))
        result[key] = decodeValue(value);
    return result;
}
const documentsBase = () => `https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents`;
/** Reads one document; `path` is everything after /documents (e.g. `users/abc`). */
export async function getDocument(path) {
    const token = await datastoreToken();
    if (!token)
        return null;
    const response = await fetch(`${documentsBase()}/${path}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok)
        return null;
    const payload = (await response.json());
    return decodeFields(payload.fields ?? {});
}
/** Merges fields into a document that may not exist yet. */
export async function setDocument(path, fields) {
    const token = await datastoreToken();
    if (!token)
        return false;
    const maskKeys = Object.keys(fields);
    const mask = maskKeys.map(key => `updateMask.fieldPaths=${encodeURIComponent(key)}`).join('&');
    const response = await fetch(`${documentsBase()}/${path}?${mask}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            fields: Object.fromEntries(maskKeys.map(key => [key, encodeValue(fields[key])])),
        }),
    });
    return response.ok;
}
/** Creates a document with an auto id inside a collection path. */
export async function createDocument(collectionPath, fields) {
    const token = await datastoreToken();
    if (!token)
        return false;
    const response = await fetch(`${documentsBase()}/${collectionPath}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, encodeValue(value)])),
        }),
    });
    return response.ok;
}
export async function listDocuments(collectionPath, pageSize = 200) {
    const token = await datastoreToken();
    if (!token)
        return [];
    const response = await fetch(`${documentsBase()}/${collectionPath}?pageSize=${pageSize}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok)
        return [];
    const payload = (await response.json());
    return (payload.documents ?? []).map(document => ({
        id: document.name?.split('/').pop() ?? '',
        data: decodeFields(document.fields ?? {}),
    }));
}
/** Writes a nested user document, kept for the Amazon callback. */
export async function writeUserDocument(uid, subcollection, documentId, fields) {
    if (!/^[A-Za-z0-9_-]{6,128}$/.test(uid))
        return false;
    return setDocument(`users/${uid}/${subcollection}/${documentId}`, fields);
}
