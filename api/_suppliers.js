/**
 * Multi-supplier sourcing adapters.
 *
 * Every credential is the platform's: it lives in this deployment's Vercel
 * environment variables and never travels to a browser or a customer's Firestore
 * document. Customers search, filter and import without any setup step.
 *
 * AliExpress and CJ expose live keyword search. 1688, Alibaba and DSers have no
 * public keyword endpoint we can sign for a tenant, so they answer with a quiet
 * "catalog" status while the app keeps serving the verified catalogue and the
 * URL importer (which works on those domains) for those suppliers.
 */
import { createHmac } from 'node:crypto';
import { fetchWithTimeout } from './_http';
export const SUPPLIERS = [
    { id: 'aliexpress', label: 'AliExpress', envKeys: ['ALIEXPRESS_APP_KEY', 'ALIEXPRESS_APP_SECRET'] },
    { id: '1688', label: '1688', envKeys: ['ONE688_API_KEY', 'ONE688_API_SECRET', 'ALIBABA_1688_APP_KEY', 'ALIBABA_1688_APP_SECRET'] },
    { id: 'cj', label: 'CJ Dropshipping', envKeys: ['CJ_API_KEY', 'CJ_EMAIL'] },
    { id: 'alibaba', label: 'Alibaba', envKeys: ['ALIBABA_API_KEY', 'ALIBABA_API_SECRET', 'ALIBABA_APP_KEY', 'ALIBABA_APP_SECRET'] },
    { id: 'dsers', label: 'DSers', envKeys: ['DSERS_API_KEY'] },
];
const env = (...names) => {
    for (const name of names) {
        const value = process.env[name]?.trim();
        if (value)
            return value;
    }
    return '';
};
export function providerFor(id) {
    return SUPPLIERS.find(item => item.id === id);
}
const toPrice = (value) => {
    const raw = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(/[^0-9.]/g, ''));
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : 0;
};
const firstImage = (...candidates) => {
    for (const candidate of candidates) {
        const value = typeof candidate === 'string' ? candidate.trim() : '';
        if (/^https?:\/\//i.test(value))
            return value.replace(/^http:\/\//i, 'https://');
    }
    return '';
};
/* ------------------------------------------------------------ AliExpress */
function aliexpressSign(params, secret) {
    const base = Object.keys(params)
        .sort()
        .map(key => `${key}${params[key]}`)
        .join('');
    return createHmac('sha256', secret).update(base).digest('hex').toUpperCase();
}
async function searchAliExpress(query) {
    const key = env('ALIEXPRESS_APP_KEY');
    const secret = env('ALIEXPRESS_APP_SECRET');
    if (!key || !secret)
        return [];
    const params = {
        app_key: key,
        method: 'aliexpress.affiliate.product.query',
        format: 'json',
        v: '2.0',
        sign_method: 'sha256',
        timestamp: String(Date.now()),
        keywords: query,
        page_no: '1',
        page_size: '20',
        target_currency: 'USD',
        target_language: 'EN',
        ship_to_country: 'US',
        sort: 'LAST_VOLUME_DESC',
    };
    const trackingId = env('ALIEXPRESS_TRACKING_ID');
    if (trackingId)
        params.tracking_id = trackingId;
    const signed = { ...params, sign: aliexpressSign(params, secret) };
    const response = await fetchWithTimeout(`https://api-sg.aliexpress.com/sync?${new URLSearchParams(signed)}`, {
        headers: { Accept: 'application/json' },
    });
    if (!response.ok)
        throw new Error(`AliExpress responded ${response.status}`);
    const payload = (await response.json());
    const rows = payload.aliexpress_affiliate_product_query_response?.resp_result?.result?.products?.product ?? [];
    return rows.map((row, index) => {
        const image = firstImage(row.product_main_image_url, row.product_small_image_urls);
        return {
            id: String(row.product_id ?? `ae-${index}`),
            title: String(row.product_title ?? 'AliExpress product'),
            image,
            images: image ? [image] : [],
            supplier: 'aliexpress',
            supplierLabel: 'AliExpress',
            price: toPrice(row.target_sale_price ?? row.sale_price),
            shipping: toPrice(row.target_shipping_fee ?? row.shipping_fee),
            rating: row.evaluate_rate ? toPrice(String(row.evaluate_rate).replace('%', '')) / 20 : undefined,
            sold: row.lastest_volume ? `${row.lastest_volume} sold` : undefined,
            variants: [],
            url: firstImage(row.promotion_link, row.product_detail_url) || String(row.product_detail_url ?? ''),
            live: true,
        };
    }).filter(item => item.title && item.url);
}
/* ------------------------------------------------------- CJ Dropshipping */
async function cjToken(email, apiKey) {
    const response = await fetchWithTimeout('https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: apiKey }),
    });
    if (!response.ok)
        throw new Error(`CJ auth responded ${response.status}`);
    const payload = (await response.json());
    const token = payload?.data?.accessToken;
    if (!token)
        throw new Error(payload?.message || 'CJ rejected the platform key');
    return token;
}
async function searchCj(query) {
    const key = env('CJ_API_KEY');
    const email = env('CJ_EMAIL');
    if (!key || !email)
        return [];
    const token = await cjToken(email, key);
    const params = new URLSearchParams({ pageNum: '1', pageSize: '20', productNameEn: query });
    const response = await fetchWithTimeout(`https://developers.cjdropshipping.com/api2.0/v1/product/list?${params}`, {
        headers: { 'CJ-Access-Token': token, Accept: 'application/json' },
    });
    if (!response.ok)
        throw new Error(`CJ responded ${response.status}`);
    const payload = (await response.json());
    const rows = payload?.data?.list ?? [];
    return rows.map((row, index) => {
        const image = firstImage(row.productImage, row.productImageSet);
        return {
            id: String(row.pid ?? row.productSku ?? `cj-${index}`),
            title: String(row.productNameEn ?? row.productName ?? 'CJ product'),
            image,
            images: image ? [image] : [],
            supplier: 'cj',
            supplierLabel: 'CJ Dropshipping',
            price: toPrice(row.sellPrice ?? row.productPrice),
            shipping: toPrice(row.shippingFee ?? row.deliveryFee),
            moq: 1,
            sold: row.listedNum ? `${row.listedNum} listed` : undefined,
            variants: Array.isArray(row.variants)
                ? row.variants.slice(0, 12).map(variant => ({
                    label: String(variant.variantNameEn ?? variant.variantKey ?? 'Variant'),
                    price: toPrice(variant.variantSellPrice) || undefined,
                }))
                : [],
            url: String(row.productLink ?? `https://www.cjdropshipping.com/product/${row.pid ?? ''}`),
            live: true,
        };
    }).filter(item => item.title && /^https?:\/\//.test(item.url));
}
export async function searchSupplier(id, query) {
    const provider = providerFor(id);
    const label = provider?.label ?? id;
    const catalogOnly = (message) => ({
        status: { id, label, ok: false, mode: 'catalog', message, results: 0 },
        results: [],
    });
    if (id === 'aliexpress' && !(env('ALIEXPRESS_APP_KEY') && env('ALIEXPRESS_APP_SECRET'))) {
        return catalogOnly('AliExpress catalogue is served from SafeDropship’s verified catalog for this keyword.');
    }
    if (id === 'cj' && !(env('CJ_API_KEY') && env('CJ_EMAIL'))) {
        return catalogOnly('CJ catalogue is served from SafeDropship’s verified catalog for this keyword.');
    }
    try {
        if (id === 'aliexpress') {
            const results = await searchAliExpress(query);
            return {
                status: { id, label, ok: true, mode: 'live', message: results.length ? `${results.length} live products` : 'No live matches for that keyword', results: results.length },
                results,
            };
        }
        if (id === 'cj') {
            const results = await searchCj(query);
            return {
                status: { id, label, ok: true, mode: 'live', message: results.length ? `${results.length} live products` : 'No live matches for that keyword', results: results.length },
                results,
            };
        }
        return catalogOnly(`${label} products are sourced through SafeDropship’s verified catalog and the URL importer.`);
    }
    catch (error) {
        const detail = error instanceof Error ? error.message : 'the supplier API did not answer';
        return {
            status: { id, label, ok: false, mode: 'catalog', message: `${label} live feed is busy — showing catalogue matches. (${detail})`, results: 0 },
            results: [],
        };
    }
}
