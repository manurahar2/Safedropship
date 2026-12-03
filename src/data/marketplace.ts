import type { Product, SafetyBadge, SourceLang, OriginHub, MarketListing, CurrencyCode } from './products'

/* ------------------------------------------------------------------ */
/* Countries, couriers and live shipping maths                         */
/* ------------------------------------------------------------------ */

export type CountryCode =
  | 'CN' | 'IN' | 'US' | 'GB' | 'KR' | 'JP' | 'DE' | 'FR'
  | 'CA' | 'AU' | 'AE' | 'TR' | 'VN' | 'BR'

export type Country = {
  code: CountryCode
  name: string
  flag: string
  currency: string
  zone: number
}

export const countries: Country[] = [
  { code: 'CN', name: 'China', flag: '🇨🇳', currency: 'USD', zone: 4 },
  { code: 'IN', name: 'India', flag: '🇮🇳', currency: 'INR', zone: 4 },
  { code: 'US', name: 'USA', flag: '🇺🇸', currency: 'USD', zone: 1 },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', currency: 'GBP', zone: 2 },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷', currency: 'USD', zone: 4 },
  { code: 'JP', name: 'Japan', flag: '🇯🇵', currency: 'JPY', zone: 4 },
  { code: 'DE', name: 'Germany', flag: '🇩🇪', currency: 'EUR', zone: 2 },
  { code: 'FR', name: 'France', flag: '🇫🇷', currency: 'EUR', zone: 2 },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', currency: 'CAD', zone: 1 },
  { code: 'AU', name: 'Australia', flag: '🇦🇺', currency: 'AUD', zone: 5 },
  { code: 'AE', name: 'UAE', flag: '🇦🇪', currency: 'AED', zone: 3 },
  { code: 'TR', name: 'Turkey', flag: '🇹🇷', currency: 'TRY', zone: 3 },
  { code: 'VN', name: 'Vietnam', flag: '🇻🇳', currency: 'VND', zone: 4 },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷', currency: 'BRL', zone: 5 },
]

export const countryOf = (code: CountryCode) => countries.find(c => c.code === code) ?? countries[0]

export type Courier = {
  id: string
  name: string
  minDays: number
  maxDays: number
  base: number
  perKg: number
  blind: boolean
  note: string
  tracking: string
}

/**
 * Transit windows below are the published lane windows shown on the site;
 * rates are modelled per route + chargeable weight in `quote()`.
 */
export const couriers: Courier[] = [
  { id: 'dhl', name: 'DHL Express Official', minDays: 3, maxDays: 5, base: 18.4, perKg: 5.6, blind: false, note: 'Fastest commercial lane · signature + full milestone scans', tracking: 'DHL-9XXXXXXXXX' },
  { id: 'fedex', name: 'FedEx International Priority', minDays: 3, maxDays: 6, base: 16.9, perKg: 5.1, blind: false, note: 'IP priority handling · customs pre-clearance included', tracking: 'FX-7XXXXXXXXX' },
  { id: 'ups', name: 'UPS Worldwide Expedited', minDays: 4, maxDays: 6, base: 15.2, perKg: 4.8, blind: false, note: 'Business address network · end-of-day pickup', tracking: '1Z-XXXXXXXXXXXX' },
  { id: 'sd-express', name: 'SafeDropship Express Line (Blind-Safe)', minDays: 4, maxDays: 7, base: 9.9, perKg: 3.4, blind: true, note: 'Neutral outer carton · zero supplier invoice · repack at our hub', tracking: 'SD-9XXXXXXXXX' },
  { id: 'yun', name: 'YunExpress / 4PX Direct Line', minDays: 5, maxDays: 8, base: 7.4, perKg: 2.9, blind: false, note: 'Best cost per gram · 220+ destination postal handovers', tracking: 'YT-XXXXXXXXXXXX' },
  { id: 'sf', name: 'SF Express / Yanwen Special Line', minDays: 6, maxDays: 9, base: 8.6, perKg: 3.1, blind: false, note: 'Strong Asia–EU coverage · battery-approved flights', tracking: 'SF-XXXXXXXXXXXX' },
  { id: 'local', name: 'USPS / Royal Mail / Delhivery / BlueDart Local', minDays: 2, maxDays: 5, base: 4.9, perKg: 1.9, blind: false, note: 'Domestic-first-mile carrier for in-country lanes', tracking: '9400XXXXXXXXXX' },
  { id: 'aramex', name: 'Aramex / EMS Global Standard', minDays: 7, maxDays: 12, base: 11.2, perKg: 3.8, blind: false, note: 'Widest MENA / LATAM / Turkey coverage · postal standard', tracking: 'AR-XXXXXXXXX' },
]

export const courierById = (id: string) => couriers.find(c => c.id === id) ?? couriers[0]

/** Route difficulty 1.00 (domestic) → 1.32 (intercontinental). */
export function routeFactor(from: CountryCode, to: CountryCode) {
  if (from === to) return 0.62
  const a = countryOf(from)
  const b = countryOf(to)
  return 1 + Math.abs(a.zone - b.zone) * 0.07
}

export function volumetricKg(l: number, w: number, h: number) {
  return (l * w * h) / 5000
}

export type QuoteInput = {
  from: CountryCode
  to: CountryCode
  grams: number
  l: number
  w: number
  h: number
  declared: number
  courierId: string
}

export type Quote = {
  courier: Courier
  chargeableKg: number
  freight: number
  fuel: number
  insurance: number
  total: number
  days: string
  eta: string
}

export function quote(input: QuoteInput): Quote {
  const courier = courierById(input.courierId)
  const chargeableKg = Math.max(0.5, input.grams / 1000, volumetricKg(input.l, input.w, input.h))
  const factor = routeFactor(input.from, input.to)
  const freight = (courier.base + courier.perKg * chargeableKg) * factor
  const fuel = freight * 0.12
  const insurance = Math.max(0, input.declared) * 0.006
  const total = freight + fuel + insurance
  const start = new Date()
  const add = (days: number) => {
    const next = new Date(start)
    next.setDate(next.getDate() + days)
    return next.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  }
  return {
    courier,
    chargeableKg,
    freight,
    fuel,
    insurance,
    total,
    days: `${courier.minDays}–${courier.maxDays} Days`,
    eta: `${add(courier.minDays)} – ${add(courier.maxDays)}`,
  }
}

export const usd = (value: number) => `$${value.toFixed(2)}`

/* ------------------------------------------------------------------ */
/* 14 categories + 12 quick service tiles                              */
/* ------------------------------------------------------------------ */

export type CategoryNode = {
  slug: string
  name: string
  base: number
  grams: number
  subs: string[]
  nouns: string[]
  mods: string[]
  zh: string
  ko: string
  ja: string
}

export const categories: CategoryNode[] = [
  {
    slug: 'womens-clothing', name: "Women's Clothing", base: 21, grams: 340,
    subs: ['Dresses', 'Knitwear', 'Loungewear', 'Activewear', 'Outerwear', 'Maternity'],
    nouns: ['Midi Dress', 'Ribbed Knit Set', 'Satin Blouse', 'Wide-Leg Trousers', 'Cropped Cardigan', 'Linen Shirt', 'Wrap Skirt', 'Puffer Vest', 'Bralette Set', 'Maxi Slip'],
    mods: ['Ribbed', 'Satin', 'Oversized', 'Linen-Blend', 'Corset', 'Pleated', 'Cropped', 'Ruched'],
    zh: '女装', ko: '여성복', ja: 'レディース',
  },
  {
    slug: 'pet-supplies', name: 'Pet Supplies', base: 16, grams: 620,
    subs: ['Dog Beds', 'Cat Trees', 'Feeders', 'Grooming', 'Travel Gear', 'Toys'],
    nouns: ['Calming Dog Bed', 'Ceramic Slow Feeder', 'Cat Tunnel Toy', 'Retractable Leash', 'Grooming Brush', 'Travel Carrier', 'Water Fountain', 'Chew Rope Set', 'Litter Mat', 'Pet Stroller'],
    mods: ['Orthopedic', 'No-Spill', 'Foldable', 'Anti-Slip', 'Self-Cleaning', 'Waterproof', 'Reflective', 'Plush'],
    zh: '宠物用品', ko: '반려동물용품', ja: 'ペット用品',
  },
  {
    slug: 'home-garden', name: 'Home & Garden', base: 24, grams: 900,
    subs: ['Storage', 'Kitchen', 'Decor', 'Lighting', 'Planters', 'Cleaning'],
    nouns: ['Storage Bench', 'Bamboo Organiser', 'Ceramic Vase', 'Wall Sconce', 'Self-Watering Planter', 'Dish Rack', 'Linen Curtain Pair', 'Aroma Diffuser', 'Laundry Sorter', 'Shelf Divider'],
    mods: ['Bamboo', 'Hammered', 'Stackable', 'Minimalist', 'Foldable', 'Marble-Effect', 'Rattan', 'Modular'],
    zh: '家居园艺', ko: '홈가든', ja: 'ホーム・ガーデン',
  },
  {
    slug: 'health-beauty', name: 'Health & Beauty', base: 18, grams: 280,
    subs: ['Skincare', 'Hair Tools', 'Massage', 'Supplements', 'Nail Care', 'Fragrance'],
    nouns: ['LED Face Mask', 'Ionic Hair Dryer', 'Neck Massager', 'Serum Set', 'Gel Nail Kit', 'Body Sculpt Roller', 'Scalp Brush', 'Aroma Humidifier', 'Teeth Whitening Kit', 'Foot Spa'],
    mods: ['Clinical', 'Cordless', '7-Colour', 'Collagen', 'Heated', 'Sonic', 'Portable', 'Pro'],
    zh: '健康美容', ko: '뷰티·건강', ja: 'ヘルス・ビューティー',
  },
  {
    slug: 'jewelry-watches', name: 'Jewelry & Watches', base: 26, grams: 90,
    subs: ['Necklaces', 'Rings', 'Earrings', 'Bracelets', 'Watches', 'Gift Sets'],
    nouns: ['Pendant Necklace', 'Signet Ring', 'Hoop Earrings', 'Tennis Bracelet', 'Chronograph Watch', 'Layered Chain', 'Charm Anklet', 'Cuff Bangle', 'Stud Set', 'Gift Box Set'],
    mods: ['18K Plated', 'Sterling', 'Moissanite', 'Minimal', 'Vintage', 'Sapphire', 'Rose-Gold', 'Hand-Set'],
    zh: '珠宝手表', ko: '주얼리·시계', ja: 'ジュエリー・時計',
  },
  {
    slug: 'mens-clothing', name: "Men's Clothing", base: 23, grams: 400,
    subs: ['Shirts', 'Hoodies', 'Jackets', 'Trousers', 'Underwear', 'Accessories'],
    nouns: ['Oversized Hoodie', 'Oxford Shirt', 'Bomber Jacket', 'Tech Joggers', 'Merino Tee', 'Cargo Shorts', 'Quilted Vest', 'Boxer Brief 3-Pack', 'Flannel Overshirt', 'Polo Shirt'],
    mods: ['Heavyweight', 'Garment-Dyed', 'Tapered', 'Water-Repellent', 'Merino', 'Relaxed', 'Quilted', 'Brushed'],
    zh: '男装', ko: '남성복', ja: 'メンズ',
  },
  {
    slug: 'bags-shoes', name: 'Bags & Shoes', base: 29, grams: 850,
    subs: ['Totes', 'Backpacks', 'Sneakers', 'Boots', 'Crossbody', 'Travel'],
    nouns: ['Leather Tote', 'Anti-Theft Backpack', 'Chunky Sneaker', 'Chelsea Boot', 'Crossbody Bag', 'Cabin Case', 'Belt Bag', 'Running Shoe', 'Weekender Duffel', 'Card Holder'],
    mods: ['Vegan Leather', 'Waterproof', 'Lightweight', 'Chunky', 'Minimal', 'Quilted', 'Ergonomic', 'Convertible'],
    zh: '箱包鞋靴', ko: '가방·신발', ja: 'バッグ・シューズ',
  },
  {
    slug: 'toys-kids', name: 'Toys & Kids', base: 17, grams: 480,
    subs: ['STEM Toys', 'Baby Gear', 'Plush', 'Games', 'Outdoor Play', 'Nursery'],
    nouns: ['Magnetic Tile Set', 'Silicone Bib', 'Weighted Plush', 'Wooden Puzzle', 'Bubble Machine', 'Baby Monitor', 'Play Mat', 'Balance Bike', 'Busy Board', 'Night Light'],
    mods: ['Montessori', 'Sensory', 'Foldable', 'Silent', 'Rechargeable', 'Non-Toxic', 'Interactive', 'Portable'],
    zh: '玩具母婴', ko: '완구·유아', ja: 'おもちゃ・キッズ',
  },
  {
    slug: 'sports-outdoors', name: 'Sports & Outdoors', base: 27, grams: 780,
    subs: ['Fitness', 'Camping', 'Cycling', 'Yoga', 'Fishing', 'Recovery'],
    nouns: ['Resistance Band Set', 'Camping Lantern', 'Bike Light Set', 'Cork Yoga Mat', 'Massage Gun', 'Trekking Poles', 'Cooling Towel', 'Hydration Vest', 'Jump Rope Pro', 'Foam Roller'],
    mods: ['Carbon', 'Solar', 'USB-C', 'Foldable', 'Anti-Slip', 'Silent', 'Compact', 'All-Weather'],
    zh: '运动户外', ko: '스포츠·아웃도어', ja: 'スポーツ・アウトドア',
  },
  {
    slug: 'consumer-electronics', name: 'Consumer Electronics', base: 44, grams: 420,
    subs: ['Audio', 'Smart Home', 'Projectors', 'Cameras', 'Wearables', 'Power'],
    nouns: ['ANC Earbuds', 'Smart Plug 4-Pack', 'Mini Projector', 'Action Camera', 'Smart Ring', 'Power Bank 20K', 'Bluetooth Speaker', 'Indoor Cam', 'VR Glasses', 'Dash Cam'],
    mods: ['4K', 'ANC', 'Magnetic', 'Solar', 'Dual-Band', 'Waterproof', 'Compact', 'AI-Tracking'],
    zh: '消费电子', ko: '소비자 전자', ja: 'コンシューマー家電',
  },
  {
    slug: 'home-improvement', name: 'Home Improvement', base: 31, grams: 1300,
    subs: ['Tools', 'Hardware', 'Plumbing', 'Paint', 'Safety', 'Garden Tools'],
    nouns: ['Cordless Drill', 'Socket Wrench Set', 'Smart Lock', 'Tile Leveller Kit', 'Work Light', 'Laser Measure', 'Tool Organiser', 'Hose Reel', 'Stud Finder', 'Safety Harness'],
    mods: ['Brushless', 'Heavy-Duty', 'Precision', 'Magnetic', 'Rechargeable', 'Adjustable', 'Industrial', 'Compact'],
    zh: '家装建材', ko: '인테리어·자재', ja: '住宅設備',
  },
  {
    slug: 'automobiles', name: 'Automobiles', base: 33, grams: 1100,
    subs: ['Car Care', 'Interior', 'Electronics', 'Tools', 'Motorcycle', 'EV'],
    nouns: ['Dash Camera', 'Seat Gap Filler', 'Tyre Inflator', 'Ceramic Coating Kit', 'Phone Mount', 'Jump Starter', 'Roof Cargo Bag', 'OBD2 Scanner', 'LED Headlight Kit', 'Car Vacuum'],
    mods: ['Wireless', 'Heavy-Duty', 'All-Season', 'Magnetic', 'Portable', 'Night-Vision', 'Waterproof', 'Fast-Charge'],
    zh: '汽车用品', ko: '자동차용품', ja: 'カー用品',
  },
  {
    slug: 'phones-accessories', name: 'Phones & Accessories', base: 19, grams: 220,
    subs: ['Cases', 'Chargers', 'Holders', 'Cables', 'Screen Protectors', 'Ring Lights'],
    nouns: ['Magnetic Case', '65W GaN Charger', 'Car Mount', 'Braided USB-C Cable', 'Privacy Glass', 'Selfie Ring Light', 'MagSafe Battery', 'Kickstand Grip', 'Lens Protector', 'Charging Dock'],
    mods: ['MagSafe', '65W', 'Tempered', 'Foldable', 'Fast-Charge', 'Shockproof', 'Ultra-Slim', 'Retractable'],
    zh: '手机配件', ko: '휴대폰 액세서리', ja: 'スマホアクセサリー',
  },
  {
    slug: 'computer-office', name: 'Computer & Office', base: 38, grams: 640,
    subs: ['Docks', 'Keyboards', 'Monitors', 'Desk Setup', 'Storage', 'Printers'],
    nouns: ['USB-C Docking Station', 'Mechanical Keyboard', 'Portable Monitor', 'Monitor Light Bar', 'NVMe Enclosure', 'Label Printer', 'Ergonomic Mouse', 'Laptop Stand', 'KVM Switch', 'Webcam 4K'],
    mods: ['12-in-1', 'Wireless', '4K60Hz', 'Aluminium', 'Silent', 'Hot-Swap', 'Ergonomic', 'Portable'],
    zh: '电脑办公', ko: '컴퓨터·오피스', ja: 'PC・オフィス',
  },
]

export const categoryBySlug = (slug: string) => categories.find(c => c.slug === slug)

export type QuickService = { key: string; label: string; sub: string; icon: string }

/** 12 tiles rendered as 2 rows × 6 icons on the home console. */
export const quickServices: QuickService[] = [
  { key: 'top-selling', label: 'Top Selling', sub: 'Live bestsellers', icon: 'flame' },
  { key: 'free-store', label: 'Free Store', sub: 'Launch in 60s', icon: 'store' },
  { key: 'escrow', label: 'Credit/Escrow Service', sub: 'Buyer protected', icon: 'shield' },
  { key: 'prime', label: 'SafeDropship Prime', sub: 'Priority 3PL', icon: 'crown' },
  { key: 'odm', label: 'ODM / Private Label', sub: 'Your brand', icon: 'pen' },
  { key: 'blind', label: 'Custom Blind Packaging', sub: 'Zero invoice', icon: 'package' },
  { key: 'pod', label: 'POD (Print on Demand)', sub: 'Print & ship', icon: 'printer' },
  { key: 'fast-shipping', label: 'Fast Shipping', sub: '3–5 day lanes', icon: 'truck' },
  { key: 'fulfilment', label: '24h Fulfillment', sub: 'Same-day pick', icon: 'clock' },
  { key: 'buy-store', label: 'Buy / Sell Your Store', sub: 'Vetted deals', icon: 'repeat' },
  { key: 'payment', label: 'Payment Agency', sub: 'Multi-currency', icon: 'wallet' },
  { key: 'ads', label: 'Advertiser / Ad Credit Agency', sub: 'Managed ads', icon: 'megaphone' },
]

/* ------------------------------------------------------------------ */
/* 300-product showcase catalog                                        */
/* ------------------------------------------------------------------ */

export type HubProfile = { hub: OriginHub; country: string; lang: SourceLang; flag: string }

const hubs: HubProfile[] = [
  { hub: '1688', country: 'China', lang: 'zh', flag: '🇨🇳' },
  { hub: 'Taobao', country: 'China', lang: 'zh', flag: '🇨🇳' },
  { hub: 'Tmall', country: 'China', lang: 'zh', flag: '🇨🇳' },
  { hub: 'AliExpress', country: 'China', lang: 'zh', flag: '🇨🇳' },
  { hub: 'Alibaba', country: 'China', lang: 'zh', flag: '🇨🇳' },
  { hub: 'CJ Dropshipping', country: 'China', lang: 'zh', flag: '🇨🇳' },
  { hub: 'IndiaMART', country: 'India', lang: 'en', flag: '🇮🇳' },
  { hub: 'Gmarket', country: 'South Korea', lang: 'ko', flag: '🇰🇷' },
  { hub: 'Coupang', country: 'South Korea', lang: 'ko', flag: '🇰🇷' },
  { hub: 'Qoo10', country: 'Japan', lang: 'ja', flag: '🇯🇵' },
  { hub: 'Rakuten', country: 'Japan', lang: 'ja', flag: '🇯🇵' },
  { hub: 'Direct Factory', country: 'China', lang: 'zh', flag: '🇨🇳' },
]

const modelCodes = ['Pro', 'Max', 'Lite', 'Air', 'Plus', 'Neo', 'Elite', 'S', 'V2', 'X']
const nativeAdj: Record<'zh' | 'ko' | 'ja', string[]> = {
  zh: ['轻奢', '便携', '加厚', '定制', '迷你', '旗舰'],
  ko: ['프리미엄', '경량', '휴대용', '대용량', '미니', '플래그십'],
  ja: ['プレミアム', '軽量', '携帯用', '大容量', 'ミニ', 'フラッグシップ'],
}
const nativeVariantNames: Record<'zh' | 'ko' | 'ja', string[]> = {
  zh: ['哑光黑', '云雾白', '酒红', '午夜蓝'],
  ko: ['매트 블랙', '아이보리', '버건디', '미드나이트 블루'],
  ja: ['マットブラック', 'アイボリー', 'バーガンディ', 'ミッドナイトブルー'],
}
const nativeDescription: Record<'zh' | 'ko' | 'ja', string> = {
  zh: '工厂直供，中性包装，支持跨境代发；不含任何发票、价格标签或品牌标识。',
  ko: '공장 직송, 중립 포장, 해외 배송 지원. 송장·가격표·브랜드 로고가 포함되지 않습니다.',
  ja: '工場直送・中立梱包・越境発送対応。請求書・価格タグ・ブランドロゴは同梱されません。',
}

export type ShowcaseProduct = {
  id: string
  name: string
  sku: string
  category: string
  categorySlug: string
  sub: string
  hub: OriginHub
  country: string
  flag: string
  lang: SourceLang
  supplier: string
  price: number
  cost: number
  units: number
  score: number
  badge: SafetyBadge
  grams: number
  rating: number
  listedAt: string
}

const badgeFor = (n: number): SafetyBadge => (n % 10 === 0 ? 'risk' : n % 10 <= 2 ? 'prep' : 'safe')

function listedDate(index: number) {
  const date = new Date(2026, 11, 3)
  date.setDate(date.getDate() - (12 + ((index * 37) % 640)))
  return date.toISOString().slice(0, 10)
}

export const showcaseProducts: ShowcaseProduct[] = (() => {
  const list: ShowcaseProduct[] = []
  const seen = new Map<string, number>()
  for (let i = 0; i < 300; i += 1) {
    const cat = categories[i % categories.length]
    const n = seen.get(cat.slug) ?? 0
    seen.set(cat.slug, n + 1)
    const hub = hubs[(i * 5) % hubs.length]
    const noun = cat.nouns[(n * 3 + i) % cat.nouns.length]
    const mod = cat.mods[(n + i) % cat.mods.length]
    const price = Math.round(cat.base * (0.74 + ((i * 37) % 58) / 100)) + 0.99
    list.push({
      id: `sc-${i + 1}`,
      name: `${mod} ${noun} ${modelCodes[i % modelCodes.length]}`,
      sku: `${cat.slug.slice(0, 3).toUpperCase()}-${1200 + i * 7}`,
      category: cat.name,
      categorySlug: cat.slug,
      sub: cat.subs[(n + 2) % cat.subs.length],
      hub: hub.hub,
      country: hub.country,
      flag: hub.flag,
      lang: hub.lang,
      supplier: `${hub.country} ${cat.nouns[n % cat.nouns.length].split(' ')[0]} Factory`,
      price,
      cost: Number((price * (0.24 + ((i * 13) % 12) / 100)).toFixed(2)),
      units: 18 + ((i * 97) % 860),
      score: 42 + ((i * 53) % 58),
      badge: badgeFor(i),
      grams: cat.grams + ((i * 29) % 260),
      rating: Number((4.2 + ((i * 7) % 8) / 10).toFixed(1)),
      listedAt: listedDate(i),
    })
  }
  return list
})()

export const showcaseById = new Map(showcaseProducts.map(product => [product.id, product]))

const trend = (start: number, end: number, wobble: number, decimals = 0) =>
  Array.from({ length: 30 }, (_, i) => {
    const base = start + ((end - start) * i) / 29
    const wave = Math.sin(i * 0.9) * wobble
    const value = Math.min(100, Math.max(decimals ? 0.5 : 1, base + wave))
    return Number(value.toFixed(decimals))
  })

const palette = ['#0B132B', '#1E3A8A', '#800020', '#9F1239', '#334155', '#475569']

/** Rebuilds a full intelligence-page record for a showcase catalog item. */
export function expandShowcase(item: ShowcaseProduct): Product {
  const cat = categoryBySlug(item.categorySlug) ?? categories[0]
  const channels: MarketListing[] = [
    { marketplace: 'Amazon US', currency: 'USD', price: Number((item.price * 1.08).toFixed(2)), units: Math.round(item.units * 0.42) },
    { marketplace: 'eBay UK', currency: 'GBP', price: Number((item.price * 0.82).toFixed(2)), units: Math.round(item.units * 0.21) },
    { marketplace: 'Etsy', currency: 'USD', price: Number((item.price * 1.12).toFixed(2)), units: Math.round(item.units * 0.14) },
    { marketplace: 'Flipkart', currency: 'INR', price: Math.round(item.price * 82), units: Math.round(item.units * 0.23) },
  ]
  const foreign = item.lang !== 'en' && (item.lang === 'zh' || item.lang === 'ko' || item.lang === 'ja')
  return {
    id: item.id,
    name: item.name,
    sku: item.sku,
    category: item.category,
    supplier: item.supplier,
    supplierRating: item.rating,
    supplierOrders: `${(3_200 + (item.units * 11)).toLocaleString()}`,
    supplierYears: 3 + (item.units % 8),
    badge: item.badge,
    cost: item.cost,
    price: item.price,
    shipping: Number((2.1 + (item.grams / 900)).toFixed(2)),
    stock: 120 + (item.units % 700),
    sanitized: item.badge === 'safe' ? 4 : 0,
    origin: { hub: item.hub, country: item.country, lang: item.lang },
    listedAt: item.listedAt,
    active: item.badge !== 'risk',
    channels,
    translation: foreign
      ? {
          lang: item.lang as 'zh' | 'ko' | 'ja',
          originalTitle: `${nativeAdj[item.lang as 'zh' | 'ko' | 'ja'][item.units % 6]} ${nativeCategory(item.categorySlug, item.lang as 'zh' | 'ko' | 'ja')} ${item.sku}`,
          originalDescription: nativeDescription[item.lang as 'zh' | 'ko' | 'ja'],
          originalVariants: nativeVariantNames[item.lang as 'zh' | 'ko' | 'ja'].slice(0, 3),
          engine: 'SafeDropship English Lock · v4.2',
        }
      : undefined,
    image: undefined,
    gallery: [],
    variants: [
      { id: 'v1', label: 'Signature Black', hex: palette[0], stock: 240, costDelta: 0 },
      { id: 'v2', label: 'Royal Blue', hex: palette[1], stock: 148, costDelta: 0.5 },
      { id: 'v3', label: 'Rich Maroon', hex: palette[2], stock: 62, costDelta: 0.8 },
    ],
    highlights: [
      `${cat.name} · ${item.sub} · verified ${item.hub} supplier with blind-safe audit`,
      `Auto-translated to English · original ${item.lang === 'en' ? 'listing already English' : 'source text hidden from buyers'}`,
      `Live 30-day demand: ${item.units.toLocaleString()} units at ${item.rating} star supplier rating`,
    ],
    specs: [
      ['Category', `${cat.name} · ${item.sub}`],
      ['Sourcing hub', `${item.hub} · ${item.country}`],
      ['Chargeable weight', `${item.grams} g`],
      ['Packaging', item.badge === 'safe' ? 'Blind-safe · no logo / no invoice' : 'Repack required at SafeDropship hub'],
      ['Stock sync', 'Every 15 min via SafeDropship cloud'],
    ],
    weight: `${item.grams} g`,
    leadTime: `${2 + (item.grams % 4)}–${4 + (item.grams % 5)} days to SafeDropship hub`,
    demand: {
      score: item.score,
      velocity: `${item.units.toLocaleString()} units sold across Amazon & Shopify in 30 days`,
      trend: `+${18 + (item.units % 140)}%`,
      saturation: item.score > 80 ? 'Low Competition — Easy to Rank' : item.score > 60 ? 'Medium — 6–12 strong sellers' : 'High — price-led',
      note: `${item.sub} demand modelled across the ${item.country} sourcing lane and marketplace sell-through.`,
    },
    market: {
      avg: Number((item.price * 1.06).toFixed(2)),
      high: Number((item.price * 1.48).toFixed(2)),
      low: Number((item.price * 0.72).toFixed(2)),
      bestOn: 'Amazon US & eBay',
    },
    regions: [
      { name: 'United States', pct: 34 },
      { name: 'United Kingdom', pct: 16 },
      { name: 'Germany', pct: 11 },
      { name: 'India', pct: 9 },
      { name: 'Canada', pct: 7 },
    ],
    demandTrend: trend(46 + (item.score % 20), item.score, 4),
    priceTrend: trend(item.price * 0.86, item.price, 0.7, 2),
    audit: item.badge === 'safe'
      ? [
          'No supplier logo on product, pouch or outer box',
          'No invoice, price sheet or promo insert inside the parcel',
          'Live stock API connected · refreshes every 15 min',
          'Dispute rate 0.4% · under the 1% marketplace threshold',
        ]
      : [
          'Branded packaging detected — blind repack required',
          'Supplier invoice included by default',
          'Manual stock sync until the API is verified',
          'Route via SafeDropship Prep before publishing',
        ],
  } as Product
}

function nativeCategory(slug: string, lang: 'zh' | 'ko' | 'ja') {
  const cat = categoryBySlug(slug)
  if (!cat) return ''
  return lang === 'zh' ? cat.zh : lang === 'ko' ? cat.ko : cat.ja
}

const expanded = new Map<string, Product>()

/** Full intelligence record for a showcase id (cached, never persisted). */
export function showcaseProduct(id: string): Product | undefined {
  const base = showcaseById.get(id)
  if (!base) return undefined
  const cached = expanded.get(id)
  if (cached) return cached
  const record = expandShowcase(base)
  expanded.set(id, record)
  return record
}

export const quickServiceRows: QuickService[][] = [quickServices.slice(0, 6), quickServices.slice(6, 12)]

export const demoCurrency = (code: string): CurrencyCode =>
  code === 'GBP' || code === 'EUR' || code === 'INR' ? code : 'USD'
