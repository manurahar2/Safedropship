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

export type LiveSupplierName = 'AliExpress' | 'Alibaba' | 'Made-in-China' | 'Banggood'

export const LIVE_SUPPLIER_NAMES: LiveSupplierName[] = ['AliExpress', 'Alibaba', 'Made-in-China', 'Banggood']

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
}

const BLOCKED = /access denied|human verification|are you a robot|punish|captcha|interception|just a moment/i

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
  const titleRe = /^##\s+\[(.+?)\]\((https:\/\/www\.alibaba\.com\/product-detail\/[^)\s]+)\)/gm
  const headings = [...text.matchAll(titleRe)]
  headings.forEach((heading, index) => {
    const id = /_(\d+)\.html/.exec(heading[2])?.[1]
    const title = decode(heading[1].replace(/\*\*/g, ''))
    if (!id || title.length < 6) return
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

/** Parses one page for the supplier it belongs to. */
export function parseSupplierPage(supplier: LiveSupplierName, text: string): LiveRow[] {
  if (supplier === 'Alibaba') return parseAlibaba(text)
  if (supplier === 'Made-in-China') return parseMadeInChina(text)
  if (supplier === 'Banggood') return parseBanggood(text)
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
