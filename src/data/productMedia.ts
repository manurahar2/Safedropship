import type { Product } from './products'
import { netProfit } from './products'
import { categories } from './marketplace'

/* ------------------------------------------------------------------ */
/* Deterministic helpers                                               */
/* ------------------------------------------------------------------ */

export function hash(input: string) {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const pick = <T,>(list: T[], seed: string, salt = 0) => list[(hash(seed) + salt) % list.length]

/* ------------------------------------------------------------------ */
/* Real product photography (bundled locally, never hotlinked)         */
/* ------------------------------------------------------------------ */

export const categoryPhotoSlugs = [
  'womens-clothing', 'pet-supplies', 'home-garden', 'health-beauty', 'jewelry-watches',
  'mens-clothing', 'bags-shoes', 'toys-kids', 'sports-outdoors', 'consumer-electronics',
  'home-improvement', 'automobiles', 'phones-accessories', 'computer-office',
] as const

export const categoryPhotos: Record<string, string> = Object.fromEntries(
  categoryPhotoSlugs.map(slug => [slug, `/products/cat-${slug}.jpg`]),
)

const categoryAlias: Record<string, string> = {
  "Women's Clothing": 'womens-clothing',
  'Pet Supplies': 'pet-supplies',
  'Home & Garden': 'home-garden',
  'Health & Beauty': 'health-beauty',
  'Jewelry & Watches': 'jewelry-watches',
  "Men's Clothing": 'mens-clothing',
  'Bags & Shoes': 'bags-shoes',
  'Toys & Kids': 'toys-kids',
  'Sports & Outdoors': 'sports-outdoors',
  'Consumer Electronics': 'consumer-electronics',
  'Home Improvement': 'home-improvement',
  Automobiles: 'automobiles',
  'Phones & Accessories': 'phones-accessories',
  'Computer & Office': 'computer-office',
  // curated catalog categories
  'Charging & Mobile Accessories': 'phones-accessories',
  'Kitchen & Home': 'home-garden',
  'Wearables & Fitness': 'health-beauty',
  'Computing & Office': 'computer-office',
}

export function slugForCategory(category: string): string {
  if (categoryAlias[category]) return categoryAlias[category]
  const node = categories.find(item => item.name === category)
  if (node) return node.slug
  return ''
}

/** Always returns a real, local photo path — never an empty or remote URL. */
export function photoFor(category: string, id = '') {
  const slug = slugForCategory(category)
  if (slug && categoryPhotos[slug]) return categoryPhotos[slug]
  return categoryPhotos[pick<string>([...categoryPhotoSlugs], id || category)]
}

export function productPhoto(product: Product) {
  return product.image ?? photoFor(product.category, product.id)
}

export function productHoverPhoto(product: Product) {
  return product.gallery[1]?.src ?? photoFor(product.category, `${product.id}-b`)
}

/* ------------------------------------------------------------------ */
/* Media gallery                                                       */
/* ------------------------------------------------------------------ */

export type MediaShot = {
  id: string
  src: string
  label: string
  kind: 'studio' | 'detail' | 'angle' | 'packaging' | 'chart' | 'warehouse'
  zoom: number
  pos: string
  flip?: boolean
  caption: string
}

const crops = [
  { label: 'Studio front', kind: 'studio' as const, zoom: 1, pos: '50% 50%', caption: 'Supplier studio shot · front elevation' },
  { label: 'Detail close-up', kind: 'detail' as const, zoom: 1.7, pos: '42% 58%', caption: 'Macro close-up · finish, texture and hardware' },
  { label: 'Reverse angle', kind: 'angle' as const, zoom: 1.28, pos: '68% 42%', flip: true, caption: 'Reverse three-quarter angle from the supplier set' },
  { label: 'Lifestyle crop', kind: 'angle' as const, zoom: 1.45, pos: '30% 34%', caption: 'Lifestyle framing used in the top-performing listing' },
]

export function productMedia(product: Product): MediaShot[] {
  const base = productPhoto(product)
  const shots: MediaShot[] = []

  if (product.gallery.length) {
    product.gallery.forEach((shot, index) => {
      shots.push({
        id: `g-${index}`,
        src: shot.src,
        label: shot.label,
        kind: index === 0 ? 'studio' : index === 1 ? 'detail' : 'angle',
        zoom: shot.zoom,
        pos: shot.pos,
        caption: `${shot.label} · supplier upload ${index + 1} of ${product.gallery.length}`,
      })
    })
  } else {
    crops.forEach((crop, index) => {
      shots.push({ id: `c-${index}`, src: base, ...crop })
    })
  }

  const extra: MediaShot[] = [
    { id: 'pack-1', src: '/products/packaging-closed.jpg', label: 'Blind packaging', kind: 'packaging', zoom: 1, pos: '50% 50%', caption: 'Neutral outer carton · no logo, no invoice, no insert' },
    { id: 'pack-2', src: '/products/packaging-open.jpg', label: 'Unboxing', kind: 'packaging', zoom: 1, pos: '50% 50%', caption: 'Insert-free unboxing exactly as the buyer receives it' },
    { id: 'wh-1', src: '/products/warehouse.jpg', label: 'Warehouse', kind: 'warehouse', zoom: 1, pos: '50% 50%', caption: 'Verified stock held at the SafeDropship fulfilment hub' },
    { id: 'chart', src: sizeChartSvg(product), label: 'Size chart', kind: 'chart', zoom: 1, pos: '50% 50%', caption: 'Dimension chart generated from the supplier spec sheet' },
  ]

  return [...shots, ...extra]
}

export function videoPoster(product: Product) {
  return product.gallery[0]?.src ?? productPhoto(product)
}

/* ------------------------------------------------------------------ */
/* Sizing, weights and the generated dimension chart                   */
/* ------------------------------------------------------------------ */

export function gramsOf(product: Product) {
  const match = product.weight.match(/(\d+(?:\.\d+)?)\s*g/)
  if (match) return Number(match[1])
  const seed = hash(product.id)
  return 180 + (seed % 1400)
}

export function dimensionsFor(product: Product) {
  const grams = gramsOf(product)
  const seed = hash(product.id)
  const l = Math.round(6 + Math.cbrt(grams) * 1.5 + (seed % 7))
  const w = Math.round(l * 0.62 + (seed % 5))
  const h = Math.round(Math.max(2, 3800 / (l * w)) + (seed % 4))
  return { l, w, h }
}

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function sizeChartSvg(product: Product) {
  const { l, w, h } = dimensionsFor(product)
  const grams = gramsOf(product)
  const gross = Math.round(grams * 1.18 + 90)
  const name = escapeXml(product.name.length > 38 ? `${product.name.slice(0, 38)}…` : product.name)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="660" viewBox="0 0 880 660" font-family="Inter, Segoe UI, Arial, sans-serif">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0B132B"/><stop offset="100%" stop-color="#101B36"/>
    </linearGradient>
    <linearGradient id="face" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1E3A8A"/><stop offset="100%" stop-color="#111C38"/>
    </linearGradient>
    <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M0 0 L10 5 L0 10 z" fill="#94A3B8"/>
    </marker>
  </defs>
  <rect width="880" height="660" fill="url(#bg)"/>
  <rect x="0" y="0" width="880" height="86" fill="#0A1024"/>
  <text x="40" y="38" fill="#E2E8F0" font-size="22" font-weight="700">${name}</text>
  <text x="40" y="66" fill="#94A3B8" font-size="15" letter-spacing="2">DIMENSION &amp; WEIGHT CHART · ${escapeXml(product.sku)}</text>
  <text x="840" y="46" text-anchor="end" fill="#F43F5E" font-size="14" font-weight="700">SAFEDROPSHIP VERIFIED</text>
  <rect x="80" y="150" width="${Math.min(420, l * 16)}" height="${Math.min(330, h * 16)}" rx="14" fill="url(#face)" stroke="#334155" stroke-width="2"/>
  <rect x="${80 + Math.min(420, l * 16) * 0.18}" y="${150 + Math.min(330, h * 16) * 0.18}" width="${Math.min(420, l * 16) * 0.64}" height="${Math.min(330, h * 16) * 0.5}" rx="10" fill="#0B132B" opacity="0.55"/>
  <text x="${80 + Math.min(420, l * 16) / 2}" y="${150 + Math.min(330, h * 16) / 2 + 6}" text-anchor="middle" fill="#94A3B8" font-size="16">FRONT VIEW</text>
  <line x1="80" y1="520" x2="${80 + Math.min(420, l * 16)}" y2="520" stroke="#94A3B8" stroke-width="1.6" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
  <text x="${80 + Math.min(420, l * 16) / 2}" y="550" text-anchor="middle" fill="#E2E8F0" font-size="16" font-weight="600">L ${l} cm</text>
  <line x1="${60}" y1="150" x2="${60}" y2="${150 + Math.min(330, h * 16)}" stroke="#94A3B8" stroke-width="1.6" marker-start="url(#arrow)" marker-end="url(#arrow)"/>
  <text x="30" y="${150 + Math.min(330, h * 16) / 2}" fill="#E2E8F0" font-size="16" font-weight="600" transform="rotate(-90 30 ${150 + Math.min(330, h * 16) / 2})" text-anchor="middle">H ${h} cm</text>
  <g font-size="16" fill="#CBD5E1">
    <text x="560" y="170" font-size="13" fill="#64748B" letter-spacing="2">SPECIFICATION</text>
    <text x="560" y="212">Product size</text><text x="840" y="212" text-anchor="end" fill="#F8FAFC" font-weight="700">${l} × ${w} × ${h} cm</text>
    <text x="560" y="252">Package size</text><text x="840" y="252" text-anchor="end" fill="#F8FAFC" font-weight="700">${l + 2} × ${w + 2} × ${h + 2} cm</text>
    <text x="560" y="292">Net weight</text><text x="840" y="292" text-anchor="end" fill="#F8FAFC" font-weight="700">${grams} g</text>
    <text x="560" y="332">Gross weight</text><text x="840" y="332" text-anchor="end" fill="#F8FAFC" font-weight="700">${gross} g</text>
    <text x="560" y="372">Volumetric</text><text x="840" y="372" text-anchor="end" fill="#F8FAFC" font-weight="700">${((l + 2) * (w + 2) * (h + 2) / 5000).toFixed(2)} kg</text>
    <text x="560" y="412">Outer carton</text><text x="840" y="412" text-anchor="end" fill="#F8FAFC" font-weight="700">${Math.max(4, Math.round(200 / Math.max(grams, 1)))} units</text>
  </g>
  <rect x="560" y="440" width="280" height="120" rx="12" fill="#800020" opacity="0.35" stroke="#9F1239"/>
  <text x="580" y="472" fill="#FECDD3" font-size="13" letter-spacing="2">BLIND-SHIP READY</text>
  <text x="580" y="502" fill="#F8FAFC" font-size="14">Neutral carton · no logo</text>
  <text x="580" y="526" fill="#F8FAFC" font-size="14">No invoice · no price tag</text>
  <text x="580" y="550" fill="#F8FAFC" font-size="14">Repack checked at hub</text>
  <text x="80" y="616" fill="#64748B" font-size="13">Measurements are converted from the supplier spec sheet. ±1 cm tolerance on soft goods.</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/* ------------------------------------------------------------------ */
/* Colour / size / plug / model axes with live per-variant maths       */
/* ------------------------------------------------------------------ */

export type AxisOption = { id: string; label: string; hex?: string; delta: number; grams: number }
export type Axis = { key: 'color' | 'size' | 'plug' | 'model'; label: string; options: AxisOption[] }

const clothingSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const shoeSizes = ['38', '39', '40', '41', '42', '43', '44', '45']

export function productAxes(product: Product): Axis[] {
  const slug = slugForCategory(product.category)
  const axes: Axis[] = []

  axes.push({
    key: 'color',
    label: 'Colour',
    options: product.variants.map((variant, index) => ({
      id: variant.id,
      label: variant.label,
      hex: variant.hex,
      delta: variant.costDelta,
      grams: index * 6,
    })),
  })

  if (slug === 'womens-clothing' || slug === 'mens-clothing') {
    axes.push({
      key: 'size',
      label: 'Size',
      options: clothingSizes.map((size, index) => ({
        id: size, label: size, delta: index >= 4 ? 0.6 : 0, grams: index * 38,
      })),
    })
  } else if (slug === 'bags-shoes') {
    axes.push({
      key: 'size',
      label: 'EU size',
      options: shoeSizes.map((size, index) => ({
        id: size, label: size, delta: index > 5 ? 0.5 : 0, grams: index * 24,
      })),
    })
  } else if (slug === 'jewelry-watches') {
    axes.push({
      key: 'size',
      label: 'Length / size',
      options: ['16 cm', '18 cm', '20 cm', 'Adjustable'].map((size, index) => ({
        id: size, label: size, delta: index === 3 ? 0.4 : 0, grams: index * 4,
      })),
    })
  } else {
    axes.push({
      key: 'size',
      label: 'Capacity / pack',
      options: ['Single', '2-Pack', '3-Pack', 'Family'].map((size, index) => ({
        id: size, label: size, delta: index * (product.cost * 0.42), grams: index * Math.round(gramsOf(product) * 0.85),
      })),
    })
  }

  if (['consumer-electronics', 'computer-office', 'phones-accessories', 'home-improvement', 'automobiles', 'home-garden'].includes(slug)) {
    axes.push({
      key: 'plug',
      label: 'Plug / voltage',
      options: [
        { id: 'us', label: 'US · 110V', delta: 0, grams: 0 },
        { id: 'eu', label: 'EU · 220V', delta: 0.3, grams: 12 },
        { id: 'uk', label: 'UK · 230V', delta: 0.4, grams: 16 },
        { id: 'in', label: 'IN · 230V', delta: 0.3, grams: 14 },
      ],
    })
  }

  axes.push({
    key: 'model',
    label: 'Model',
    options: [
      { id: 'standard', label: 'Standard', delta: 0, grams: 0 },
      { id: 'pro', label: 'Pro', delta: Number((product.cost * 0.28).toFixed(2)), grams: 42 },
      { id: 'elite', label: 'Elite', delta: Number((product.cost * 0.55).toFixed(2)), grams: 86 },
    ],
  })

  return axes
}

export type VariantPick = Record<string, string>

export type ResolvedVariant = {
  cost: number
  price: number
  grams: number
  stock: number
  label: string
  sku: string
  net: number
  marginPct: number
  delta: number
}

export function resolveVariant(product: Product, pick: VariantPick, axes: Axis[]): ResolvedVariant {
  let delta = 0
  let grams = gramsOf(product)
  const labels: string[] = []
  axes.forEach(axis => {
    const option = axis.options.find(item => item.id === pick[axis.key]) ?? axis.options[0]
    delta += option.delta
    grams += option.grams
    labels.push(option.label)
  })
  const cost = Number((product.cost + delta).toFixed(2))
  const price = Number(Math.max(cost * 1.6, product.price + delta * 2.35).toFixed(2))
  const key = `${product.id}-${axes.map(axis => pick[axis.key] ?? 'x').join('-')}`
  const stock = 6 + (hash(key) % 940)
  const profit = netProfit(price, cost, product.shipping, false)
  return {
    cost,
    price,
    grams,
    stock,
    delta,
    label: labels.join(' · '),
    sku: `${product.sku}-${axes.map(axis => (pick[axis.key] ?? axis.options[0].id).toString().slice(0, 3).toUpperCase()).join('')}`,
    net: profit.net,
    marginPct: profit.marginPct,
  }
}

/* ------------------------------------------------------------------ */
/* A-to-Z specification sheet                                          */
/* ------------------------------------------------------------------ */

const materials: Record<string, string> = {
  'womens-clothing': 'Viscose–elastane rib knit · OEKO-TEX certified',
  'mens-clothing': '380 gsm combed cotton fleece · pre-shrunk',
  'pet-supplies': 'Memory foam · 600D oxford shell · food-grade silicone',
  'home-garden': 'Bamboo, stoneware ceramic and powder-coated steel',
  'health-beauty': 'Medical-grade ABS, borosilicate glass, silicone',
  'jewelry-watches': '316L stainless steel · 18K gold PVD plating · cubic zirconia',
  'bags-shoes': 'Vegan PU leather, 900D polyester lining, rubber outsole',
  'toys-kids': 'BPA-free ABS, FSC beech wood, OEKO-TEX plush fabric',
  'sports-outdoors': 'Cork, natural rubber, 600D ripstop nylon, anodised alloy',
  'consumer-electronics': 'ABS + PC housing, aluminium heatsink, tempered glass',
  'home-improvement': 'Chrome-vanadium steel, glass-filled nylon, die-cast alloy',
  automobiles: 'ABS housing, TPU cable, IP68 silicone seals',
  'phones-accessories': 'Polycarbonate shell, liquid silicone, braided nylon',
  'computer-office': 'CNC aluminium, ABS keycaps, tempered glass',
}

const hsCodes: Record<string, string> = {
  'womens-clothing': '6104.43', 'mens-clothing': '6110.20', 'pet-supplies': '6307.90',
  'home-garden': '7323.99', 'health-beauty': '8509.80', 'jewelry-watches': '7117.19',
  'bags-shoes': '4202.92', 'toys-kids': '9503.00', 'sports-outdoors': '9506.91',
  'consumer-electronics': '8518.30', 'home-improvement': '8467.21', automobiles: '8543.70',
  'phones-accessories': '8504.40', 'computer-office': '8471.80',
}

const batteryText: Record<string, string> = {
  'consumer-electronics': '3.7V 2,000 mAh Li-ion · USB-C 5V/2A · UN38.3 + MSDS on file',
  'phones-accessories': '3.85V 5,000 mAh Li-polymer · PD 20W · UN38.3 certified',
  'computer-office': 'Bus powered 100W PD passthrough · no internal cell',
  'health-beauty': '3.7V 1,200 mAh Li-ion · magnetic charging dock',
  'home-improvement': '18V 2.0 Ah Li-ion pack · 1.5A charger included',
  automobiles: '12V DC vehicle input · 15,000 mAh jump-start cell',
  'sports-outdoors': '3.7V 800 mAh Li-ion · USB-C, solar top-up',
  'toys-kids': '3.7V 600 mAh Li-ion · USB-C, screw-secured battery bay',
}

export type SpecRow = { label: string; value: string; tone?: 'good' | 'warn' }

export function azSpecs(product: Product, variant?: ResolvedVariant, axes: Axis[] = []): SpecRow[] {
  const slug = slugForCategory(product.category) || 'home-garden'
  const { l, w, h } = dimensionsFor(product)
  const grams = variant?.grams ?? gramsOf(product)
  const gross = Math.round(grams * 1.18 + 90)
  const colors = product.variants.length
  const sizeAxis = axes.find(axis => axis.key === 'size')
  const plugAxis = axes.find(axis => axis.key === 'plug')
  const modelAxis = axes.find(axis => axis.key === 'model')
  const warehouseCity: Record<string, string> = {
    China: 'Shenzhen · SafeDropship Hub CN-1',
    India: 'Jaipur · SafeDropship Hub IN-2',
    'South Korea': 'Incheon · Partner Hub KR-1',
    Japan: 'Osaka · Partner Hub JP-1',
    USA: 'Ontario, CA · SafeDropship Hub US-3',
    'United Kingdom': 'Manchester · Partner Hub UK-1',
  }

  return [
    { label: 'SKU / Model number', value: variant?.sku ?? product.sku },
    { label: 'Brand / ODM status', value: 'Unbranded · ODM & private label ready from 300 units' },
    { label: 'Material', value: materials[slug] ?? 'Supplier-declared composite · MSDS on file' },
    { label: 'Product dimensions (L×W×H)', value: `${l} × ${w} × ${h} cm` },
    { label: 'Package dimensions', value: `${l + 2} × ${w + 2} × ${h + 2} cm · double-boxed` },
    { label: 'Net weight', value: `${grams} g` },
    { label: 'Gross weight', value: `${gross} g including carton and filler` },
    { label: 'Battery / voltage', value: batteryText[slug] ?? 'Not applicable · no battery or powered parts' },
    { label: 'HS customs code', value: `${hsCodes[slug] ?? '8479.89'} · declared as per country tariff` },
    { label: 'Origin warehouse', value: `${product.origin.country} · ${product.origin.hub} · ${warehouseCity[product.origin.country] ?? 'Verified supplier warehouse'}` },
    { label: 'Processing time', value: '24–48 h pick & pack · 6-day dispatch guarantee' },
    { label: 'Stock on hand', value: `${variant?.stock ?? product.stock} units · synced every 15 min` },
    { label: 'Colourways', value: `${colors} colourways · ${sizeAxis ? sizeAxis.options.length : 1} sizes · ${plugAxis ? `${plugAxis.options.length} plug types` : 'single voltage'}` },
    { label: 'Model tiers', value: modelAxis ? modelAxis.options.map(option => option.label).join(' / ') : 'Standard' },
    { label: 'Certifications', value: product.badge === 'safe' ? 'CE · FCC · RoHS · UKCA on file' : 'CE · RoHS only · FCC pending' },
    { label: 'Warranty', value: '12 months supplier warranty · 30-day replacement' },
    { label: 'MOQ (B2B)', value: '1 unit dropship · 50 units mixed pallet · 300 units private label' },
    { label: 'Barcode', value: `EAN ${String(hash(product.sku) % 9_000_000_000 + 1_000_000_000).padStart(13, '0')}` },
    {
      label: 'Blind-shipping compliance',
      value: product.badge === 'safe'
        ? 'Zero-invoice compliant · neutral carton, no logo, no insert'
        : product.badge === 'prep'
          ? 'Needs prep repack before it ships blind-safe'
          : 'Fails as-is · route through SafeDropship Prep first',
      tone: product.badge === 'safe' ? 'good' : 'warn',
    },
  ]
}

/* ------------------------------------------------------------------ */
/* Rich English description                                            */
/* ------------------------------------------------------------------ */

export type Description = {
  intro: string
  bullets: string[]
  usage: string[]
  contents: string[]
  care: string[]
}

export function productDescription(product: Product): Description {
  const slug = slugForCategory(product.category)
  const cat = categories.find(item => item.slug === slug)
  const noun = (cat?.nouns[hash(product.sku) % (cat?.nouns.length || 1)] ?? product.category).toLowerCase()
  const grams = gramsOf(product)

  return {
    intro: `${product.name} is sourced directly from ${product.supplier} (${product.origin.country}) and translated into clean English by the SafeDropship English Lock engine. The supplier listing, packaging and manuals are re-written for ${product.origin.lang === 'en' ? 'US/UK buyers' : 'Western buyers'} — no source text, watermarks or factory branding reaches your store. Every unit ships in a plain neutral carton with no invoice, so the parcel reads as your own brand from the moment it lands.`,
    bullets: [
      ...product.highlights,
      `Verified ${cat?.name ?? product.category} SKU with ${product.supplierRating}★ supplier rating across ${product.supplierOrders} fulfilled orders`,
      `Chargeable weight ${grams} g · volumetric and dead-weight verified before quoting`,
      `Dropship 1 unit or scale to a B2B pallet — the same audit applies either way`,
    ],
    usage: [
      `Unpack and check the ${noun} against the size chart inside the lid before first use.`,
      slug === 'womens-clothing' || slug === 'mens-clothing'
        ? 'Wash cold on a delicate cycle, reshape while damp and dry flat away from direct heat.'
        : 'Wipe the exterior with a soft damp cloth; do not submerge unless the spec sheet says IP-rated.',
      slug === 'consumer-electronics' || slug === 'phones-accessories' || slug === 'computer-office'
        ? 'Charge fully with the supplied cable before pairing, then hold the pairing button for 3 seconds.'
        : 'Store in the supplied dust bag or carton when not in use to keep the finish factory-fresh.',
      'Register the 12-month supplier warranty in your seller dashboard within 30 days of the first sale.',
    ],
    contents: [
      `1 × ${product.name}`,
      slug === 'consumer-electronics' || slug === 'phones-accessories' || slug === 'computer-office'
        ? '1 × USB-C charging cable (1 m)'
        : '1 × protective sleeve / dust bag',
      '1 × English quick-start card (unbranded)',
      '1 × blind-safe outer carton with no supplier logo or invoice',
    ],
    care: [
      'Avoid solvents, abrasive pads and prolonged direct sunlight.',
      'Inspect the seal and stitching on arrival; report defects within 48 h for a free replacement.',
      'Keep the plain outer carton for returns — it is already marketplace-compliant.',
    ],
  }
}

/* ------------------------------------------------------------------ */
/* Supplier reliability                                                */
/* ------------------------------------------------------------------ */

export type SupplierProfile = {
  name: string
  country: string
  rating: number
  reliability: number
  onTime: number
  responseHours: number
  disputeRate: number
  orders: string
  years: number
  warehouse: string
  badges: string[]
}

/* ------------------------------------------------------------------ */
/* MOQ / order-quantity helpers                                        */
/* ------------------------------------------------------------------ */

export function allowsSinglePiece(productOrId: Product | string) {
  const id = typeof productOrId === 'string' ? productOrId : productOrId.id
  return hash(id) % 5 !== 0
}

export function isBulkSupplier(productOrId: Product | string) {
  const id = typeof productOrId === 'string' ? productOrId : productOrId.id
  return hash(id) % 3 === 0 || !allowsSinglePiece(id)
}

export type VolumeTier = { label: string; min: number; max: number; discountPct: number; unitCost: number }

export function volumeTiers(cost: number): VolumeTier[] {
  return [
    { label: '1–9 pcs', min: 1, max: 9, discountPct: 0, unitCost: cost },
    { label: '10–49 pcs', min: 10, max: 49, discountPct: 6, unitCost: Number((cost * 0.94).toFixed(2)) },
    { label: '50–199 pcs', min: 50, max: 199, discountPct: 12, unitCost: Number((cost * 0.88).toFixed(2)) },
    { label: '200+ pcs', min: 200, max: Infinity, discountPct: 18, unitCost: Number((cost * 0.82).toFixed(2)) },
  ]
}

export function supplierProfile(product: Product): SupplierProfile {
  const seed = hash(product.sku)
  return {
    name: product.supplier,
    country: product.origin.country,
    rating: product.supplierRating,
    reliability: Math.min(99, Math.round(product.supplierRating * 19 + (seed % 7))),
    onTime: Math.min(99.4, Number((92 + (seed % 74) / 10).toFixed(1))),
    responseHours: Number((0.4 + (seed % 26) / 10).toFixed(1)),
    disputeRate: Number((0.2 + (seed % 18) / 10).toFixed(1)),
    orders: product.supplierOrders,
    years: product.supplierYears,
    warehouse: `${product.origin.hub} · ${product.origin.country}`,
    badges: [
      product.badge === 'safe' ? 'Blind-safe audited' : 'Prep repack required',
      '24–48h dispatch SLA',
      `${product.supplierYears} yrs verified`,
    ],
  }
}
