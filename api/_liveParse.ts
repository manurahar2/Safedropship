/**
 * Parsers for the supplier pages the live search reads.
 *
 * Kept free of React and of every dependency so the same functions run in the
 * Vercel function (`api/live-search.ts`) and, through `src/premium/live.ts`, in
 * the browser fallback. Every field comes from the supplier's own page: the
 * title, price, photo and product link are copied, never generated.
 *
 * The AliExpress and Alibaba readers parse the public markdown rendering of the
 * storefront (https://r.jina.ai); Made-in-China is parsed from its own HTML,
 * which only a server can fetch because the site sends no CORS headers.
 */

export type LiveSupplierName =
  | 'Amazon'
  | 'AliExpress'
  | 'Alibaba'
  | 'Made-in-China'
  | 'Banggood'
  | 'LightInTheBox'
  | '1688'
  | 'DHgate'
  | 'CJ Dropshipping'
  | 'Temu'
  | 'Global Sources'
  | 'Spocket'
  | 'Zendrop'

export const LIVE_SUPPLIER_NAMES: LiveSupplierName[] = [
  'Amazon', 'AliExpress', 'Alibaba', '1688', 'Made-in-China', 'Banggood', 'LightInTheBox',
  'DHgate', 'CJ Dropshipping', 'Temu', 'Global Sources', 'Spocket', 'Zendrop',
]

/** One product read from a supplier page. */
export type LiveRow = {
  id: string
  title: string
  image: string
  price: number
  wasPrice?: number
  rating?: number
  sold?: string
  soldCount?: number
  moq?: string
  url: string
  supplier: LiveSupplierName
  /** True when the supplier only publishes a keyword page, not one product. */
  collection?: boolean
}

const BLOCKED = /access denied|human verification|security verification|are you a robot|not a robot|punish|captcha|interception|just a moment|validation\.html|enter the characters you see below|api-services-support@amazon\.com/i

/** True when the reader answered with a login wall, captcha or an error page. */
export function isBlocked(text: string): boolean {
  return BLOCKED.test(text.slice(0, 600))
}

export const decode = (value: string) =>
  value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()

export const money = (value: string | undefined) => {
  const amount = Number((value ?? '').replace(/,/g, ''))
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0
}

/** “1.2K+ sold” / “900+ sold” -> 1200 / 900. */
export function soldCount(sold?: string): number {
  const match = sold?.match(/([\d,.]+)\s*(k|m)?/i)
  if (!match) return 0
  const base = Number(match[1].replace(/,/g, ''))
  if (!Number.isFinite(base)) return 0
  const factor = /k/i.test(match[2] ?? '') ? 1000 : /m/i.test(match[2] ?? '') ? 1_000_000 : 1
  return base * factor
}

/* ----------------------------------------------------------------- Amazon */

/**
 * Amazon's keyword page is server-rendered, so the deployment reads its own HTML
 * with a USD preference cookie and every field is copied from that page: the ASIN
 * gives the product address, the `h2` gives the title, `s-image` the photo, and
 * `a-offscreen` the price. A price in another currency is left at zero rather than
 * being shown as dollars.
 */
export function parseAmazon(html: string): LiveRow[] {
  if (isBlocked(html.slice(0, 4000))) return []

  const rows: LiveRow[] = []
  const seen = new Set<string>()
  const blocks = html.split('data-component-type="s-search-result"').slice(1)
  for (const block of blocks) {
    const asin = /data-asin="([A-Z0-9]{10})"/.exec(block)?.[1]
    if (!asin || seen.has(asin)) continue

    const heading = /<h2[^>]*?(?:aria-label="([^"]{5,400})"|>\s*<span[^>]*>([^<]{5,400})<\/span>)/.exec(block)
    const title = decode(heading?.[1] ?? heading?.[2] ?? '')
    if (title.length < 6) continue

    const image = /<img[^>]*class="s-image"[^>]*src="([^"]+)"/.exec(block)?.[1]
      ?? /<img[^>]*src="([^"]+)"[^>]*class="s-image"/.exec(block)?.[1]
      ?? ''
    const priceText = /<span class="a-offscreen">\s*\$\s*([\d][\d,]*(?:\.\d{1,2})?)\s*<\/span>/.exec(block)?.[1]
    const price = money(priceText)
    const rating = Number(/\b([0-5]\.\d)\s+out of 5 stars/i.exec(block)?.[1])
    const reviews = /aria-label="([\d,]{2,})\s+ratings?"/i.exec(block)?.[1]
      ?? /class="a-size-base s-underline-text">\s*([\d,]{2,})\s*</i.exec(block)?.[1]

    seen.add(asin)
    rows.push({
      id: asin,
      title: title.slice(0, 240),
      image: image.replace(/^http:\/\//, 'https://'),
      price,
      rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : undefined,
      /* Amazon publishes ratings, not sales, so the count is labelled as such and
         is never shown as units sold. */
      sold: reviews ? `${reviews} ratings` : undefined,
      url: `https://www.amazon.com/dp/${asin}`,
      supplier: 'Amazon',
    })
  }
  return rows
}

/* --------------------------------------------------------------- Alibaba */

/**
 * Alibaba renders each offer as `[![Image N](photo)](product-detail/…)` followed
 * by `## [Title](…)` and a price line, so photos are mapped by product id and
 * titles read separately.
 */
export function parseAlibaba(text: string): LiveRow[] {
  if (isBlocked(text)) return []

  const photos = new Map<string, string>()
  const photoRe = /\[!\[Image\s+\d+(?::\s*[^\]]*)?\]\((https:\/\/[^)\s]+)\)\]\((https:\/\/www\.alibaba\.com\/product-detail\/[^)\s]+)\)/g
  for (const match of text.matchAll(photoRe)) {
    const id = /_(\d+)\.html/.exec(match[2])?.[1]
    if (id && !photos.has(id)) photos.set(id, match[1])
  }

  const details = new Map<string, { price: number; moq?: string; sold?: string }>()
  const detailRe = /\[\$\s?([\d][\d,.]*)(?:\s*-\s*[\d][\d,.]*)?\s*(?:Min\.?\s*order:\s*([\d,]+\s*\w+))?\s*([^\]]{0,40})\]\(\s*(https:\/\/www\.alibaba\.com\/product-detail\/[^)\s]+)\)/g
  for (const match of text.matchAll(detailRe)) {
    const id = /_(\d+)\.html/.exec(match[4])?.[1]
    if (!id || details.has(id)) continue
    details.set(id, {
      price: money(match[1]),
      moq: match[2],
      sold: /([\d,.]+\s*[KkMm]?\+?)\s*sold/i.exec(match[3] ?? '')?.[1],
    })
  }

  const rows: LiveRow[] = []
  /* A card title can start with its own thumbnail — `## [![Image N](photo)Title](…)`
     — so the image form is allowed inside the link text before the title. */
  const titleRe = /^##\s+\[((?:!\[[^\]]*\]\([^)]*\)|[^\]])*)\]\((https:\/\/www\.alibaba\.com\/product-detail\/[^)\s]+)\)/gm
  const headings = [...text.matchAll(titleRe)]
  headings.forEach((heading, index) => {
    const id = /_(\d+)\.html/.exec(heading[2])?.[1]
    const title = decode(heading[1].replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\*\*/g, ''))
    if (!id || title.length < 6 || /^https?:/i.test(title)) return
    const start = heading.index ?? 0
    const end = headings[index + 1]?.index ?? text.length
    const block = text.slice(start, Math.min(end, start + 1600))
    const detail = details.get(id)
    const price = detail?.price || money(/\$\s?([\d][\d,.]*)/.exec(block)?.[1])
    if (!price) return
    const moq = detail?.moq ?? /Min\.?\s*order:\s*([\d,]+\s*\w+)/i.exec(block)?.[1]
    const sold = detail?.sold ?? /([\d,.]+\s*[KkMm]?\+?)\s*sold/i.exec(block)?.[1]
    rows.push({
      id,
      title,
      image: photos.get(id) ?? '',
      price,
      sold: sold ? `${sold} sold` : undefined,
      soldCount: soldCount(sold),
      moq: moq ? `MOQ ${moq}` : undefined,
      url: heading[2].split('?')[0],
      supplier: 'Alibaba',
    })
  })
  return rows
}

/* ------------------------------------------------------------- AliExpress */

/**
 * Every AliExpress card ends with its item link, so the link anchors one product
 * and the text since the previous link holds its title, photo, price and rating.
 */
export function parseAliExpress(text: string): LiveRow[] {
  if (isBlocked(text)) return []

  const links = [...text.matchAll(/https?:\/\/(?:www\.)?aliexpress\.(?:us|com)\/item\/(\d+)\.html/g)]
  const rows: LiveRow[] = []
  links.forEach((link, index) => {
    const start = index === 0 ? Math.max(0, (link.index ?? 0) - 6000) : links[index - 1].index ?? 0
    const block = text.slice(start, link.index)

    const headings = [...block.matchAll(/###\s+(.+?)(?=\s*\$|\s*!\[|$)/gm)].map(match => match[1].trim()).filter(Boolean)
    const altTitles = [...block.matchAll(/!\[Image\s+\d+:\s*([^\]]{12,300})\]/g)].map(match => match[1].trim())
    const title = decode((headings.at(-1) ?? altTitles.at(-1) ?? '').replace(/\*\*/g, ''))
    if (title.length < 6) return

    const headingAt = block.lastIndexOf('###')
    const priceLine = block.slice(headingAt >= 0 ? headingAt : 0)
    const prices = [...priceLine.matchAll(/\$\s?([\d][\d,.]*)/g)].map(match => money(match[1])).filter(Boolean)
    const price = prices[0] ?? 0
    if (!price) return
    const wasPrice = prices.slice(1, 4).find(value => value > price)
    const rating = Number(/\b([45]\.\d)\b/.exec(priceLine.replace(/\$[\d.]+/g, ''))?.[1])
    const sold = /([\d,.]+\s*[KkMm]?\+?)\s*sold/i.exec(priceLine)?.[1]

    const hero = [...block.matchAll(/!\[Image\s+\d+:\s*[^\]]+\]\((https:\/\/[^)\s]+)\)/g)]
      .map(match => match[1])
      .filter(url => /\.(jpe?g|png|webp|avif)/i.test(url) && !/\/(\d{2,3}x\d{2,3})\.(png|jpg)/i.test(url))
      .at(-1)

    rows.push({
      id: link[1],
      title,
      image: hero ?? '',
      price,
      wasPrice,
      rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : undefined,
      sold: sold ? `${sold} sold` : undefined,
      soldCount: soldCount(sold),
      url: `https://www.aliexpress.com/item/${link[1]}.html`,
      supplier: 'AliExpress',
    })
  })
  return rows
}

/* --------------------------------------------------------- Made-in-China */

/**
 * Made-in-China's search page is server-rendered, but its price sits several
 * thousand characters below the product link, so each card is read from its
 * `<h2>` title to the `US$…` range under it. Only a server can read this page,
 * because the site sends no CORS header for the browser.
 */
export function parseMadeInChina(html: string): LiveRow[] {
  if (isBlocked(html)) return []

  /* Every card is one `<h2>` product title, and the page lists its prices in the
     same order, so the two lists are paired by position rather than by distance. */
  const anchors = [...html.matchAll(
    /<h2[^>]*>\s*<a[^>]+href="(https:\/\/([a-z0-9-]+)\.en\.made-in-china\.com\/product\/([A-Za-z0-9]+)\/[^"]+?\.html)"[^>]*>([\s\S]{5,600}?)<\/a>\s*<\/h2>/g,
  )]
  const prices = [...html.matchAll(
    /<strong class="price">\s*US\$\s*<span>\s*([\d.,]+)<\/span>(?:\s*-\s*<span>\s*([\d.,]+)<\/span>)?([\s\S]{0,600})/g,
  )]
  const rows: LiveRow[] = []
  const seen = new Set<string>()

  anchors.forEach((anchor, index) => {
    const [, url, , id, rawTitle] = anchor
    if (!id || seen.has(id)) return
    const price = money(prices[index]?.[1])
    const title = decode(rawTitle.replace(/<[^>]+>/g, ' ')).slice(0, 240)
    if (!price || title.length < 6) return
    seen.add(id)

    const at = anchor.index ?? 0
    const previous = anchors[index - 1]?.index ?? 0
    /* The photo is the last real image since the previous card, or the first one
       just after the title when the layout puts it there. */
    const before = html.slice(previous, at)
    const after = html.slice(at, anchors[index + 1]?.index ?? at + 6000)
    const pick = (text: string, last: boolean) => {
      const found = [...text.matchAll(/data-original="(https:\/\/[^"]+\.(?:jpe?g|png|webp))/gi)]
        .map(match => match[1])
        .filter(image => !/micstatic\.com\/landing/i.test(image))
      return last ? found.at(-1) : found[0]
    }
    const image = pick(before, true) ?? pick(after, false) ?? ''

    const moq = /<span>\s*([\d,]+\s*(?:Pieces?|Units?|Sets?|Bags?|Boxes?|Pairs?|Cartons?))\s*<\/span>/i.exec(prices[index]?.[3] ?? '')?.[1]
    rows.push({
      id,
      title,
      image,
      price,
      moq: moq ? `MOQ ${moq}` : undefined,
      url: url.replace(/^http:\/\//, 'https://'),
      supplier: 'Made-in-China',
    })
  })
  return rows
}

/* --------------------------------------------------------------- Banggood */

/**
 * Banggood renders one product per line of its search page: the photo link, the
 * product link ending in `-p-<id>.html`, the current and old `US$` price, the
 * review count and the rating. Every field is copied from that line.
 */
export function parseBanggood(text: string): LiveRow[] {
  if (isBlocked(text)) return []

  const rows: LiveRow[] = []
  const seen = new Set<string>()
  for (const line of text.split('\n')) {
    const head = /!\[Image \d+:\s*([^\]]{6,400})\]\((https:\/\/[^)\s]+)\)\]\((https:\/\/www\.banggood\.com\/[^)\s]*?-p-(\d+)\.html[^)\s]*)\)/.exec(line)
    if (!head) continue
    const [, rawTitle, image, url, id] = head
    if (!id || seen.has(id)) continue

    const tail = line.slice((head.index ?? 0) + head[0].length)
    const prices = [...tail.matchAll(/US\$\s*([\d][\d,.]*)/g)].map(match => money(match[1])).filter(Boolean)
    const price = prices[0] ?? 0
    if (!price) continue
    const wasPrice = prices.slice(1).find(value => value > price)
    const rating = Number(/-reviews-p\d+\.html\)\s*([0-5]\.\d+)/.exec(line)?.[1])
    const reviews = /\[(\d[\d,]*)\s+reviews?\]/i.exec(line)?.[1]
    const title = decode(rawTitle)
    if (title.length < 6) continue

    seen.add(id)
    rows.push({
      id,
      title,
      image,
      price,
      wasPrice,
      rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : undefined,
      sold: reviews ? `${reviews} reviews` : undefined,
      url: url.split('?')[0],
      supplier: 'Banggood',
    })
  }
  return rows
}

/* ---------------------------------------------------------- LightInTheBox */

/**
 * LightInTheBox renders one product per line: the photo carries the title, the
 * current price is wrapped by the reader as `_$_ 14 _.49_`, the old price follows
 * as `$28.78`, then the rating, then the product link ending in `_p<id>.html`.
 */
export function parseLightInTheBox(text: string): LiveRow[] {
  if (isBlocked(text)) return []

  const rows: LiveRow[] = []
  const seen = new Set<string>()
  /* Every product link ends its own card, so the card is the text between the
     nearest titled photo before the link and the link itself. */
  for (const link of text.matchAll(/(https:\/\/www\.lightinthebox\.com\/en\/p\/[^)\s]+?_p(\d+)\.html)/g)) {
    const id = link[2]
    if (!id || seen.has(id)) continue
    const before = text.slice(Math.max(0, (link.index ?? 0) - 6000), link.index)
    const photo = [...before.matchAll(/!\[Image \d+:\s*([^\]]{6,400})\]\((https:\/\/[^)\s]+)\)/g)].at(-1)
    if (!photo) continue
    const title = decode(photo[1])
    if (title.length < 6) continue

    const card = before.slice(photo.index ?? 0)
    const prices = [...card.matchAll(/(?:_\$_\s*|\$)\s*([\d,]+)\s*(?:_\s*)?(?:\.\s*|_\s*\.\s*)(\d{2})/g)]
      .map(match => money(`${match[1]}.${match[2]}`))
      .filter(Boolean)
    const price = prices[0] ?? 0
    if (!price) continue
    const wasPrice = prices.slice(1).find(value => value > price)
    const rating = Number(/\b([45]\.\d)\b/.exec(card.slice(-40))?.[1])

    seen.add(id)
    rows.push({
      id,
      title,
      image: photo[2],
      price,
      wasPrice,
      rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : undefined,
      url: link[1],
      supplier: 'LightInTheBox',
    })
  }
  return rows
}

/* ------------------------------------------------------------------- 1688 */

/**
 * 1688's English product search lists each offer on one line: the photo with the
 * title, the price with the cents bolded (`$**4**.15`), the minimum order and how
 * many sold, then the `detail.1688.com/offer/<id>.html` link.
 */
export function parse1688(text: string): LiveRow[] {
  if (isBlocked(text)) return []

  const rows: LiveRow[] = []
  const seen = new Set<string>()
  for (const line of text.split('\n')) {
    const link = /(https:\/\/detail\.1688\.com\/offer\/(\d+)\.html)/.exec(line)
    if (!link) continue
    const id = link[2]
    if (!id || seen.has(id)) continue

    const head = /!\[Image \d+:\s*([^\]]{6,400})\]\((https:\/\/[^)\s]+)\)/.exec(line)
    const title = decode(head?.[1] ?? '')
    if (title.length < 6) continue

    const price = money(/\$\*\*(\d+)\*\*\.(\d{2})/.exec(line)?.slice(1).join('.') ?? /\$\s?([\d][\d,]*(?:\.\d{1,2})?)/.exec(line)?.[1])
    if (!price) continue
    const sold = /([\d,.]+)\s*sold/i.exec(line)?.[1]
    const moq = /(?:Low\s*)?MOQ[:：]?\s*([\d,]+\s*(?:sets?|pieces?|units?|pairs?|boxes?|pcs)?)/i.exec(line)?.[1]

    seen.add(id)
    rows.push({
      id,
      title,
      image: head?.[2] ?? '',
      price,
      sold: sold ? `${sold} sold` : undefined,
      soldCount: soldCount(sold),
      moq: moq ? `MOQ ${moq.trim()}` : undefined,
      url: link[1],
      supplier: '1688',
    })
  }
  return rows
}

/* ------------------------------------------------------- public index page */

export type IndexEntry = { title: string; url: string; snippet: string; price: number }

/** The real address behind an index link: DuckDuckGo wraps its results as
 *  `/l/?uddg=<encoded>`; every other index prints the address itself. */
function indexUrl(target: string): string {
  const encoded = /[?&]uddg=([^&]+)/.exec(target)?.[1]
  if (!encoded) return /^https?:\/\//.test(target) ? target : ''
  try {
    const url = decodeURIComponent(encoded)
    return /^https?:\/\//.test(url) ? url : ''
  } catch {
    return ''
  }
}

/**
 * Reads a public index reply into entries. The index is only used for suppliers
 * whose own search answers with a CAPTCHA; the title and the address it returns
 * point at a real supplier page. Three shapes are accepted, because each index
 * renders its results differently: markdown heading links, plain markdown links,
 * and the “URL: …” blocks a search API prints.
 */
export function parseSearchIndex(text: string): IndexEntry[] {
  const entries: IndexEntry[] = []
  const seen = new Set<string>()

  const add = (rawTitle: string, target: string, snippet: string) => {
    const url = indexUrl(target)
    if (!url || seen.has(url)) return
    const title = decode(rawTitle.replace(/\*\*/g, ''))
      .replace(/^\s*\[?\d{1,3}\]?[.)]?\s+/, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (!title) return
    const cleanSnippet = decode(snippet.replace(/\s+/g, ' ')).trim()
    const price = money(/\$\s?([\d][\d,]*(?:\.\d{1,2})?)/.exec(cleanSnippet)?.[1])
    seen.add(url)
    entries.push({ title, url, snippet: cleanSnippet, price })
  }

  const headings = [...text.matchAll(/^#{1,4}\s+\[(.+?)\]\((https?:\/\/[^)]+)\)/gm)]
  headings.forEach((heading, index) => {
    const start = heading.index ?? 0
    const end = headings[index + 1]?.index ?? text.length
    add(heading[1], heading[2], text.slice(start, end).replace(/\]\(http[^)]+\)/g, ' '))
  })

  for (const link of text.matchAll(/\[([^\]\n]{3,200})\]\((https?:\/\/[^)\s]+)\)/g)) {
    add(link[1], link[2], '')
  }

  /* A search API prints its results as a title line, then `URL: …`, then the
     description, which carries no markdown link to parse. */
  const lines = text.split('\n')
  lines.forEach((line, index) => {
    const url = /^\s*URL\s*:\s*(https?:\/\/\S+)/i.exec(line)?.[1]
    if (!url) return
    let title = ''
    for (let back = index - 1; back >= 0 && back > index - 4; back -= 1) {
      const candidate = lines[back].replace(/^#{1,6}\s*/, '').replace(/^\s*[-*]\s*/, '').trim()
      if (candidate && !/^URL/i.test(candidate)) { title = candidate; break }
    }
    add(title, url, lines.slice(index + 1, index + 4).join(' '))
  })
  return entries
}

/**
 * How to find a supplier's pages when its own search answers with a CAPTCHA: the
 * domain to ask the public index about, the product path its listings use, and the
 * keyword page to fall back to when no single product is indexed.
 */
export type IndexRoute = { host: string; product: RegExp; keyword: RegExp }

export const INDEX_ROUTES: Partial<Record<LiveSupplierName, IndexRoute>> = {
  DHgate: {
    host: 'dhgate.com',
    product: /dhgate\.com\/product\/[^/?#"' ]+/i,
    keyword: /dhgate\.com\/wholesale\/[^/?#"' ]+\.html/i,
  },
  'CJ Dropshipping': {
    host: 'cjdropshipping.com',
    product: /cjdropshipping\.com\/product\/[^/?#"' ]+/i,
    keyword: /cjdropshipping\.com\/(list|category|collection)\/[^/?#"' ]+/i,
  },
  Temu: {
    host: 'temu.com',
    product: /temu\.com\/[^?\s"' ]*?-g-\d+\.html/i,
    keyword: /temu\.com\/[^?\s"' ]*?-s\.html/i,
  },
  'Global Sources': {
    host: 'globalsources.com',
    product: /globalsources\.com\/(product|pd)\/[^/?#"' ]+/i,
    keyword: /globalsources\.com\/(manufacturers|searchList)\/[^/?#"' ]+/i,
  },
  Spocket: {
    host: 'spocket.co',
    product: /spocket\.co\/dropship\/[a-z-]+\/[^/?#"' ]+/i,
    keyword: /spocket\.co\/dropship\/(other|all)[^/?#"' ]*/i,
  },
  Zendrop: {
    host: 'zendrop.com',
    product: /zendrop\.com\/product\/\d+/i,
    keyword: /zendrop\.com\/(winning-products|catalog|trending-products)/i,
  },
}

/* ------------------------------------------------------- product page detail */

/** The price and photo one supplier product page publishes, for a row the index
 *  returned with neither. */
export type PageDetail = { title: string; image: string; price: number }

const SHOP_PREFIX = /^(?:Spocket\s*\|\s*Dropship\s*\|\s*|Dropship\s+)/i

/** Where each supplier keeps its own product photos, so a page's chrome is not
 *  mistaken for its product picture. */
const PHOTO_HOST: Partial<Record<LiveSupplierName, RegExp>> = {
  Spocket: /(^|\.)spocket\.co$/i,
  Zendrop: /(^|\.)zendrop\.com$/i,
  DHgate: /(^|\.)dhgate\.com$/i,
  'CJ Dropshipping': /(^|\.)cjdropshipping\.com$/i,
}

/**
 * Reads the title, the photo and the price of one product page the public index
 * returned. Spocket and Zendrop still render their product page to an automated
 * read; DHgate and CJ answer with a security check, which returns null so their
 * cards keep saying the price is not published instead of showing a guess.
 */
export function parseProductDetail(supplier: LiveSupplierName, text: string): PageDetail | null {
  if (isBlocked(text)) return null

  const title = decode(
    (/^Title:\s*(.+)$/m.exec(text)?.[1] ?? /^#\s+(.+)$/m.exec(text)?.[1] ?? '')
      .replace(SHOP_PREFIX, '')
      .replace(/\s+[-|–]\s+(DHgate|Spocket|Zendrop|CJ Dropshipping)\s*$/i, ''),
  )

  const photos = [...text.matchAll(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g)]
    .map(match => match[1])
    .filter(url => /\.(?:jpe?g|png|webp)(?:\?|$)/i.test(url))
    .filter(url => !/favicon|\/logo|logo\.|\/flags?\/|sprite|avatar|review|icon|payment|badge|pixel/i.test(url))
  const owner = PHOTO_HOST[supplier]
  const onOwnerSite = owner
    ? photos.filter(url => {
        try { return owner.test(new URL(url).hostname) } catch { return false }
      })
    : []

  /* Zendrop prints the supplier cost under a label and the shipping cost a few
     lines later, so the label wins and the plain list is only the fallback. */
  const labelled = supplier === 'Zendrop' ? /Product\s*cost\s*\$?\s*([\d,.]+)/i.exec(text)?.[1] : undefined
  const dollars = [...text.matchAll(/\$\s?([\d][\d,]*(?:\.\d{1,2})?)/g)]
    .map(match => money(match[1]))
    .filter(value => value > 0)

  const detail: PageDetail = {
    title,
    image: onOwnerSite[0] ?? photos[0] ?? '',
    price: money(labelled) || dollars[0] || 0,
  }
  return detail.title || detail.image || detail.price ? detail : null
}

/**
 * Which rows to read a product page for, taken one per supplier per round, so two
 * readable suppliers each get a finished card instead of the first supplier using
 * the whole budget.
 */
export function hydrationTargets(rows: LiveRow[], suppliers: LiveSupplierName[], limit: number): LiveRow[] {
  const groups = suppliers.map(supplier => rows.filter(row =>
    row.supplier === supplier && !row.collection && (!row.price || !row.image)))
  const targets: LiveRow[] = []
  for (let round = 0; targets.length < limit; round += 1) {
    let added = false
    for (const group of groups) {
      const row = group[round]
      if (!row) continue
      targets.push(row)
      added = true
      if (targets.length >= limit) break
    }
    if (!added) break
  }
  return targets
}

/**
 * Fills a row from its own product page. Everything the page publishes is copied;
 * a field it does not publish keeps what the index already gave, and a longer page
 * title replaces the truncated one the index returned.
 */
export function hydrateRow(row: LiveRow, detail: PageDetail | null): LiveRow {
  if (!detail) return row
  return {
    ...row,
    title: detail.title.length > row.title.length + 3 ? detail.title : row.title,
    image: detail.image || row.image,
    price: detail.price || row.price,
  }
}

/**
 * Where the suppliers that normally answer are found when their own keyword page
 * returns nothing for an ordinary keyword: the index is asked about the same
 * domain, so the supplier still lists its real product pages instead of nothing.
 */
export const FALLBACK_INDEX_ROUTES: Partial<Record<LiveSupplierName, IndexRoute>> = {
  AliExpress: {
    host: 'aliexpress.com',
    product: /aliexpress\.(?:us|com)\/item\/\d+\.html/i,
    keyword: /aliexpress\.(?:us|com)\/w\//i,
  },
  Alibaba: {
    host: 'alibaba.com',
    product: /alibaba\.com\/product-detail\//i,
    /* Its keyword listings live under /showroom and /productgrouplist; the index
       returns the latter far more often than a plain search page. */
    keyword: /alibaba\.com\/(?:trade\/search|showroom|productgrouplist)/i,
  },
  '1688': {
    host: '1688.com',
    product: /detail\.1688\.com\/offer\/\d+\.html/i,
    keyword: /1688\.com\/(?:en\/product-search|chanpin)/i,
  },
  Banggood: {
    host: 'banggood.com',
    product: /banggood\.com\/[^?#\s]*-p-\d+\.html/i,
    keyword: /banggood\.com\/search\//i,
  },
  LightInTheBox: {
    host: 'lightinthebox.com',
    product: /lightinthebox\.com\/en\/p\/[^?#\s]+_p\d+\.html/i,
    keyword: /lightinthebox\.com\/search/i,
  },
  'Made-in-China': {
    host: 'made-in-china.com',
    product: /made-in-china\.com\/product\//i,
    keyword: /made-in-china\.com\//i,
  },
}

/**
 * Cleans the page title an index returns: drops a trailing shop name and the
 * “sold on Temu” tail, so a card shows the product rather than the storefront.
 */
export function tidyIndexTitle(title: string): string {
  let value = decode(title)
    .replace(/\s*[-|–·]\s*(DHgate|Temu|CJ Dropshipping|Global Sources|Spocket|Zendrop|Wholesale|AliExpress|Alibaba|1688|Made-in-China|Banggood|LightInTheBox)\s*$/i, '')
    .replace(/\s+sold on (Temu|DHgate).*$/i, '')
    .replace(/^(?:Spocket|Zendrop|DHgate|Temu|CJ Dropshipping|Global Sources)\s*[|·]\s*(?:Dropship\s*[|·]\s*)?/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  const parts = value.split(/\s*[·|]\s*/).filter(Boolean)
  if (parts.length > 1 && parts.every(part => part.toLowerCase() === parts[0].toLowerCase())) value = parts[0]
  return value
}

/**
 * The title for a row the index returned. When the page title only names the
 * shop, the words in the product address are used; an id-only address keeps a
 * plain “product <id>” label rather than pretending to a name it did not publish.
 */
export function indexRowTitle(supplier: LiveSupplierName, title: string, url: string): string {
  const clean = tidyIndexTitle(title)
  if (clean.length >= 12 && clean.toLowerCase() !== supplier.toLowerCase()) return clean
  const fromUrl = titleFromUrl(url)
  if (fromUrl) return fromUrl
  try {
    const id = /(\d{4,})/.exec(new URL(url).pathname)?.[1]
    return id ? `${supplier} product ${id}` : ''
  } catch {
    return ''
  }
}

/**
 * A readable title from a product address, used when the index returns a page
 * title that names the shop instead of the product. Returns '' when the address
 * has no words in it (an id-only path).
 */
export function titleFromUrl(url: string): string {
  try {
    const last = new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? ''
    const words = last
      .replace(/\.(html?|php|aspx?)$/i, '')
      .replace(/-p-\d+$/i, '')
      .replace(/_p\d+$/i, '')
      .replace(/-g-\d+$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\b\d{4,}\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (words.length < 4 || /^\d+$/.test(words)) return ''
    return words.replace(/\b[a-z]/g, letter => letter.toUpperCase()).slice(0, 120)
  } catch {
    return ''
  }
}

/** Which supplier a product address belongs to. */
export function supplierForUrl(url: string): LiveSupplierName | null {
  const host = (() => {
    try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
  })()
  if (/(^|\.)amazon\.|(^|\.)amzn\./.test(host)) return 'Amazon'
  if (/aliexpress\./.test(host)) return 'AliExpress'
  if (/alibaba\./.test(host)) return 'Alibaba'
  if (/(^|\.)1688\./.test(host)) return '1688'
  if (/made-in-china\./.test(host)) return 'Made-in-China'
  if (/banggood\./.test(host)) return 'Banggood'
  if (/lightinthebox\.|rightinthebox\./.test(host)) return 'LightInTheBox'
  if (/dhgate\./.test(host)) return 'DHgate'
  if (/cjdropshipping\./.test(host)) return 'CJ Dropshipping'
  if (/temu\./.test(host)) return 'Temu'
  if (/globalsources\./.test(host)) return 'Global Sources'
  if (/spocket\./.test(host)) return 'Spocket'
  if (/zendrop\./.test(host)) return 'Zendrop'
  return null
}

/** Parses one page for the supplier it belongs to. */
export function parseSupplierPage(supplier: LiveSupplierName, text: string): LiveRow[] {
  if (supplier === 'Amazon') return parseAmazon(text)
  if (supplier === 'Alibaba') return parseAlibaba(text)
  if (supplier === 'Made-in-China') return parseMadeInChina(text)
  if (supplier === 'Banggood') return parseBanggood(text)
  if (supplier === 'LightInTheBox') return parseLightInTheBox(text)
  if (supplier === '1688') return parse1688(text)
  return parseAliExpress(text)
}

export function dedupeRows(rows: LiveRow[]): LiveRow[] {
  const seen = new Set<string>()
  return rows.filter(row => {
    const key = row.url || `${row.supplier}:${row.id}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
