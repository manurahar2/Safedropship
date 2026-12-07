/**
 * POST /api/import-url
 *
 * Body: { url: string }
 *
 * Fetches a supplier product page server-side (no CORS in the way) and reads the
 * structured product data every one of these storefronts publishes: OpenGraph
 * tags, `product:price:amount` meta and schema.org JSON-LD offers, images and
 * variants. No API key is needed for this path.
 */
import { send, readBody, parseHttpUrl, fetchWithTimeout } from './_http';
import { requireUser } from './_auth';
const ALLOWED_HOSTS = [
    'aliexpress.com', 'aliexpress.us', 'alibaba.com', '1688.com',
    'cjdropshipping.com', 'dsers.com', 'www.aliexpress.com', 'm.aliexpress.com',
    'm.1688.com', 'detail.1688.com', 'www.alibaba.com', 'm.alibaba.com',
];
function supplierFor(host) {
    const clean = host.replace(/^www\./, '').toLowerCase();
    if (clean.includes('aliexpress'))
        return { id: 'aliexpress', label: 'AliExpress' };
    if (clean.includes('1688'))
        return { id: '1688', label: '1688' };
    if (clean.includes('alibaba'))
        return { id: 'alibaba', label: 'Alibaba' };
    if (clean.includes('cjdropshipping'))
        return { id: 'cj', label: 'CJ Dropshipping' };
    if (clean.includes('dsers'))
        return { id: 'dsers', label: 'DSers' };
    return null;
}
const ALLOWED = (host) => {
    const clean = host.toLowerCase();
    return ALLOWED_HOSTS.some(allowed => clean === allowed || clean.endsWith(`.${allowed}`));
};
function decodeEntities(value) {
    return value
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;/g, "'")
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ')
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}
function meta(html, ...keys) {
    for (const key of keys) {
        const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const patterns = [
            new RegExp(`<meta[^>]+(?:property|name|itemprop)=["']${escaped}["'][^>]*content=["']([^"']+)["']`, 'i'),
            new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["']${escaped}["']`, 'i'),
        ];
        for (const pattern of patterns) {
            const match = html.match(pattern);
            if (match?.[1])
                return decodeEntities(match[1]).trim();
        }
    }
    return '';
}
function collectJsonLd(html) {
    const found = [];
    const blocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ?? [];
    for (const block of blocks) {
        const json = block.replace(/^[\s\S]*?>/, '').replace(/<\/script>$/i, '').trim();
        try {
            const parsed = JSON.parse(json);
            const push = (value) => {
                if (!value || typeof value !== 'object')
                    return;
                if (Array.isArray(value)) {
                    value.forEach(push);
                    return;
                }
                found.push(value);
                const graph = value['@graph'];
                if (Array.isArray(graph))
                    graph.forEach(push);
            };
            push(parsed);
        }
        catch {
            /* a malformed block must not fail the import */
        }
    }
    return found;
}
const asArray = (value) => (Array.isArray(value) ? value : value ? [value] : []);
const httpImages = (value) => asArray(value)
    .map(item => (typeof item === 'string' ? item : typeof item === 'object' && item ? item.url : ''))
    .map(item => (typeof item === 'string' ? item.trim() : ''))
    .filter(item => /^https?:\/\//i.test(item))
    .map(item => item.replace(/^http:\/\//i, 'https://'));
const toPrice = (value) => {
    if (value && typeof value === 'object') {
        const offer = value;
        return toPrice(offer.price ?? offer.lowPrice ?? offer.highPrice);
    }
    const raw = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(/[^0-9.]/g, ''));
    return Number.isFinite(raw) && raw > 0 ? Math.round(raw * 100) / 100 : 0;
};
/** Pure parser, exported so it can be exercised against fixtures without a network call. */
export function parseProductPage(html, url, supplier) {
    const blocks = collectJsonLd(html);
    const productBlock = blocks.find(block => {
        const type = block['@type'];
        return type === 'Product' || (Array.isArray(type) && type.includes('Product'));
    }) ?? blocks.find(block => block.name && (block.offers || block.image)) ?? {};
    const title = String(productBlock.name
        ?? meta(html, 'og:title', 'twitter:title', 'title')
        ?? '').trim();
    const images = [
        ...httpImages(productBlock.image),
        meta(html, 'og:image', 'og:image:secure_url', 'twitter:image', 'image'),
    ].filter((item, index, all) => item && all.indexOf(item) === index);
    const offers = asArray(productBlock.offers)[0];
    const price = toPrice(offers?.price ?? offers?.lowPrice)
        || toPrice(meta(html, 'product:price:amount', 'og:price:amount', 'itemprop:price'));
    const currency = String(offers?.priceCurrency ?? meta(html, 'product:price:currency', 'og:price:currency') ?? 'USD').toUpperCase();
    const shipping = toPrice(meta(html, 'product:shipping:amount'));
    const description = String(productBlock.description ?? meta(html, 'og:description', 'description') ?? '').slice(0, 600);
    const variants = asArray(productBlock.hasVariant ?? productBlock.variants).map((variant, index) => {
        const item = variant;
        return {
            label: String(item.name ?? item.sku ?? `Variant ${index + 1}`),
            price: toPrice(item.offers) || undefined,
        };
    });
    if (!title || (!images.length && !price))
        return null;
    return {
        title,
        description,
        image: images[0] ?? '',
        images: images.slice(0, 8),
        price,
        shipping,
        currency,
        variants: variants.slice(0, 20),
        supplier: supplier?.id ?? 'aliexpress',
        supplierLabel: supplier?.label ?? 'Supplier',
        url: url.toString(),
        live: true,
    };
}
export default async function handler(req, res) {
    if (req.method !== 'POST') {
        send(res, 405, { ok: false, error: 'Use POST.' });
        return;
    }
    if (!(await requireUser(req, res)))
        return;
    const body = readBody(req) ?? {};
    const url = parseHttpUrl(body.url);
    if (!url) {
        send(res, 400, { ok: false, error: 'Paste a full product link, including https://' });
        return;
    }
    if (!ALLOWED(url.hostname)) {
        send(res, 400, {
            ok: false,
            error: 'That domain is not supported yet. Use AliExpress, 1688, Alibaba, CJ Dropshipping or DSers product links.',
        });
        return;
    }
    const supplier = supplierFor(url.hostname);
    let html = '';
    try {
        const response = await fetchWithTimeout(url.toString(), {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9',
            },
            redirect: 'follow',
        }, 12000);
        if (!response.ok) {
            send(res, 502, {
                ok: false,
                error: `The supplier page answered ${response.status}. It may be blocking automated reads — open the link and import it from the Chrome extension instead.`,
            });
            return;
        }
        html = await response.text();
    }
    catch {
        send(res, 502, {
            ok: false,
            error: 'Could not reach that supplier page. Check the link, then try again or use the Chrome extension.',
        });
        return;
    }
    const product = parseProductPage(html, url, supplier);
    if (!product) {
        send(res, 422, {
            ok: false,
            error: 'That page did not expose product data. Open the product and use the SafeDropship Chrome extension, or check that the link points at a single product.',
        });
        return;
    }
    send(res, 200, { ok: true, product });
}
