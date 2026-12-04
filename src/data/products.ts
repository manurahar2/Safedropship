export type SafetyBadge = 'safe' | 'prep' | 'risk'
export type Routing = 'direct' | 'prep'

export type ProductVariant = {
  id: string
  label: string
  hex: string
  stock: number
  costDelta: number
}

export type GalleryShot = {
  src: string
  label: string
  zoom: number
  pos: string
}

export type OriginHub = '1688' | 'Taobao' | 'Tmall' | 'Gmarket' | 'Coupang' | 'Qoo10' | 'Rakuten' | 'IndiaMART' | 'AliExpress' | 'Alibaba' | 'CJ Dropshipping' | 'DSers' | 'Direct Factory'
export type SourceLang = 'zh' | 'ko' | 'ja' | 'en'
export type CurrencyCode = 'USD' | 'GBP' | 'EUR' | 'INR'

export type MarketListing = {
  marketplace: string
  currency: CurrencyCode
  price: number
  units: number
}

export type ProductOrigin = { hub: OriginHub; country: string; lang: SourceLang }

export type SourceTranslation = {
  lang: Exclude<SourceLang, 'en'>
  originalTitle: string
  originalDescription: string
  originalVariants: string[]
  engine: string
}

export const langLabel: Record<SourceLang, string> = { zh: 'Chinese', ko: 'Korean', ja: 'Japanese', en: 'English' }
export const langNative: Record<SourceLang, string> = { zh: '中文', ko: '한국어', ja: '日本語', en: 'English' }

export type Product = {
  id: string
  name: string
  sku: string
  category: string
  supplier: string
  supplierRating: number
  supplierOrders: string
  supplierYears: number
  badge: SafetyBadge
  cost: number
  price: number
  shipping: number
  stock: number
  sanitized: number
  origin: ProductOrigin
  listedAt: string
  active: boolean
  channels: MarketListing[]
  translation?: SourceTranslation
  image?: string
  gallery: GalleryShot[]
  variants: ProductVariant[]
  highlights: string[]
  specs: [string, string][]
  weight: string
  leadTime: string
  demand: { score: number; velocity: string; trend: string; saturation: string; note: string }
  market: { avg: number; high: number; low: number; bestOn: string }
  regions: { name: string; pct: number }[]
  demandTrend: number[]
  priceTrend: number[]
  audit: string[]
}

export const safetyMeta: Record<SafetyBadge, { label: string; short: string; cls: string }> = {
  safe: {
    label: 'Verified Blind-Safe Supplier',
    short: 'Blind-safe · ships with no logo, invoice or insert',
    cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
  },
  prep: {
    label: 'Route via SafeDropship Prep Warehouse (+$0.35/unit)',
    short: 'Needs blind repack before it is Amazon/eBay safe',
    cls: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
  },
  risk: {
    label: 'High Risk: Standard Packaging (Not Amazon/eBay Safe)',
    short: 'Standard packaging — not Amazon/eBay safe yet',
    cls: 'bg-red-500/15 text-red-400 border-red-500/40',
  },
}

const series = (start: number, end: number, wobble: number, decimals = 0) =>
  Array.from({ length: 30 }, (_, i) => {
    const base = start + ((end - start) * i) / 29
    const wave = Math.sin(i * 0.9) * wobble
    const value = Math.min(100, Math.max(decimals ? 0.5 : 1, base + wave))
    return Number(value.toFixed(decimals))
  })

export const catalog: Product[] = [
  {
    id: '1',
    name: 'Magnetic Wireless Charging Stand',
    sku: 'CHG-STAND-BLK',
    category: 'Charging & Mobile Accessories',
    supplier: 'Shenzhen VoltTech Factory',
    supplierRating: 4.9,
    supplierOrders: '38,400',
    supplierYears: 9,
    badge: 'safe',
    cost: 6.4,
    price: 29.9,
    shipping: 2.4,
    stock: 842,
    sanitized: 3,
    origin: { hub: '1688', country: 'China', lang: 'zh' },
    listedAt: '2025-08-14',
    active: true,
    channels: [
      { marketplace: 'Amazon US', currency: 'USD', price: 34.99, units: 140 },
      { marketplace: 'eBay UK', currency: 'GBP', price: 27.5, units: 65 },
      { marketplace: 'Etsy', currency: 'USD', price: 36.0, units: 42 },
      { marketplace: 'Flipkart', currency: 'INR', price: 2499, units: 90 },
    ],
    translation: {
      lang: 'zh',
      originalTitle: '磁吸折叠无线充电支架 15W 铝合金',
      originalDescription: '铝合金折叠支架，磁吸 15W 快充，支持 iPhone 与安卓设备，随附 Type-C 数据线。',
      originalVariants: ['哑光黑', '午夜蓝', '珍珠白'],
      engine: 'SafeDropship English Lock · v4.2',
    },
    image: '/products/charging-stand.jpg',
    gallery: [
      { src: '/products/charging-stand.jpg', label: 'Front · studio', zoom: 1, pos: '50% 50%' },
      { src: '/products/charging-stand.jpg', label: 'Detail · hinge & plate', zoom: 1.7, pos: '46% 62%' },
      { src: '/products/charging-stand.jpg', label: 'Angle · retail box view', zoom: 1.25, pos: '68% 34%' },
    ],
    variants: [
      { id: 'v1', label: 'Matte Black', hex: '#0B132B', stock: 842, costDelta: 0 },
      { id: 'v2', label: 'Midnight Royal', hex: '#1E3A8A', stock: 318, costDelta: 0.6 },
      { id: 'v3', label: 'Pearl White', hex: '#E2E8F0', stock: 96, costDelta: 0.4 },
    ],
    highlights: [
      '15W Qi-certified coil keeps MagSafe speed on iPhone and Android alike',
      'One-piece anodised hinge tested to 20,000 folds — zero returns in 6 months',
      'Ships double-boxed, so marketplace parcels arrive undamaged',
    ],
    specs: [
      ['Output', '15W max · QC 3.0 + PD 20W input'],
      ['Compatibility', 'iPhone 12–17 · Galaxy S21–S25 · AirPods Pro'],
      ['Material', 'Anodised aluminium + anti-slip silicone base'],
      ['In the box', 'Stand, 1m USB-C cable, blind-safe manual'],
      ['Certification', 'CE · FCC · RoHS · Qi ID'],
    ],
    weight: '286 g',
    leadTime: '2–4 days to SafeDropship hub',
    demand: {
      score: 92,
      velocity: '4,820+ units sold across Amazon & Shopify in 30 days',
      trend: '+164%',
      saturation: 'Low Competition — Easy to Rank',
      note: 'Demand accelerated for 3 straight weeks after the iPhone 17 launch cycle.',
    },
    market: { avg: 34.8, high: 49.99, low: 21.5, bestOn: 'Amazon US & eBay' },
    regions: [
      { name: 'United States', pct: 38 },
      { name: 'United Kingdom', pct: 17 },
      { name: 'Canada', pct: 11 },
      { name: 'India', pct: 9 },
      { name: 'EU · DE / FR / NL', pct: 8 },
    ],
    demandTrend: series(38, 100, 3),
    priceTrend: series(31.4, 34.8, 0.7, 2),
    audit: [
      'No supplier logo on product, pouch or outer box',
      'No invoice or price sheet inside the parcel',
      'No promotional inserts or QR codes',
      'Live stock API connected · refreshes every 15 min',
      'Dispute rate 0.4% · under the 1% marketplace threshold',
    ],
  },
  {
    id: '2',
    name: 'Portable Blender Pro 400ml',
    sku: 'BLND-PRO-400',
    category: 'Kitchen & Home',
    supplier: 'CJ Direct · Yiwu Hub',
    supplierRating: 4.7,
    supplierOrders: '21,900',
    supplierYears: 6,
    badge: 'prep',
    cost: 8.1,
    price: 34.5,
    shipping: 3.1,
    stock: 214,
    sanitized: 5,
    origin: { hub: 'CJ Dropshipping', country: 'China', lang: 'zh' },
    listedAt: '2025-11-02',
    active: true,
    channels: [
      { marketplace: 'Amazon US', currency: 'USD', price: 39.99, units: 96 },
      { marketplace: 'Shopify Store', currency: 'USD', price: 39.9, units: 120 },
      { marketplace: 'TikTok Shop', currency: 'USD', price: 36.5, units: 74 },
    ],
    translation: {
      lang: 'zh',
      originalTitle: '便携式电动榨汁杯 400ml USB 充电',
      originalDescription: '六叶不锈钢刀头，USB-C 充电，单次充电可榨 18 杯，食品级 Tritan 杯体。',
      originalVariants: ['樱花粉 / 白', '宝蓝 / 白', '全黑 500ml'],
      engine: 'SafeDropship English Lock · v4.2',
    },
    image: '/products/blender.jpg',
    gallery: [
      { src: '/products/blender.jpg', label: 'Front · studio', zoom: 1, pos: '50% 50%' },
      { src: '/products/blender.jpg', label: 'Detail · blade base', zoom: 1.65, pos: '52% 72%' },
      { src: '/products/blender.jpg', label: 'Angle · cup lid view', zoom: 1.3, pos: '60% 26%' },
    ],
    variants: [
      { id: 'v1', label: 'Maroon / White', hex: '#9F1239', stock: 214, costDelta: 0 },
      { id: 'v1b', label: 'Royal Blue / White', hex: '#1E3A8A', stock: 141, costDelta: 0 },
      { id: 'v2', label: 'All Black 500ml', hex: '#111827', stock: 58, costDelta: 1.1 },
    ],
    highlights: [
      'Six stainless blades crush frozen fruit in 25 seconds — the demo that sells it',
      'USB-C rechargeable, 18 blends per charge, ideal for gym and travel bundles',
      'Highest save-to-cart rate of any kitchen SKU in the catalog',
    ],
    specs: [
      ['Capacity', '400 ml BPA-free Tritan'],
      ['Motor', '175W · 22,000 RPM · 6-blade stainless'],
      ['Battery', '2,000 mAh · USB-C · 18 blends per charge'],
      ['In the box', 'Blender cup, lid, cable, blind-safe manual'],
      ['Certification', 'CE · FDA food-contact · RoHS'],
    ],
    weight: '512 g',
    leadTime: '3–5 days · prep repack adds 24 h',
    demand: {
      score: 88,
      velocity: '3,140+ units sold across Shopify & TikTok Shop in 30 days',
      trend: '+92%',
      saturation: 'Low–Medium — 6 strong sellers',
      note: 'Short-form video traffic is compounding; supply is the only constraint.',
    },
    market: { avg: 39.9, high: 54.0, low: 27.99, bestOn: 'Shopify & TikTok Shop' },
    regions: [
      { name: 'United States', pct: 34 },
      { name: 'United Kingdom', pct: 15 },
      { name: 'Canada', pct: 12 },
      { name: 'EU · DE / FR / NL', pct: 11 },
      { name: 'India', pct: 6 },
    ],
    demandTrend: series(46, 100, 4),
    priceTrend: series(36.2, 39.9, 0.8, 2),
    audit: [
      'Supplier logo printed on the cup body — removed at prep',
      'Parcel includes a CJ promotional card — removed at prep',
      'Outer carton carries supplier branding — over-boxed at prep',
      'Live stock API connected · refreshes every 15 min',
      'Dispute rate 0.9% · inside threshold after repack',
    ],
  },
  {
    id: '3',
    name: 'Smart Fitness Band X9 (Branded Box)',
    sku: 'FIT-BAND-X9',
    category: 'Wearables & Fitness',
    supplier: 'Guangzhou FitLine Co.',
    supplierRating: 4.2,
    supplierOrders: '12,600',
    supplierYears: 4,
    badge: 'risk',
    cost: 4.9,
    price: 19.99,
    shipping: 2.2,
    stock: 3,
    sanitized: 0,
    origin: { hub: 'Taobao', country: 'China', lang: 'zh' },
    listedAt: '2025-02-11',
    active: false,
    channels: [
      { marketplace: 'eBay UK', currency: 'GBP', price: 21.99, units: 70 },
      { marketplace: 'Amazon IN', currency: 'INR', price: 1799, units: 130 },
      { marketplace: 'Amazon UK', currency: 'GBP', price: 24.99, units: 30 },
      { marketplace: 'Wish', currency: 'USD', price: 8.99, units: 210 },
    ],
    translation: {
      lang: 'zh',
      originalTitle: '智能运动手环 X9 心率血氧监测',
      originalDescription: '1.47 英寸彩屏，心率与血氧监测，7 天续航，磁吸充电，附品牌彩盒。',
      originalVariants: ['黑色 44mm', '酒红 44mm', '蓝色 40mm'],
      engine: 'SafeDropship English Lock · v4.2',
    },
    image: '/products/fitness-band.jpg',
    gallery: [
      { src: '/products/fitness-band.jpg', label: 'Front · studio', zoom: 1, pos: '50% 50%' },
      { src: '/products/fitness-band.jpg', label: 'Detail · strap & sensor', zoom: 1.7, pos: '38% 60%' },
      { src: '/products/fitness-band.jpg', label: 'Angle · branded retail box', zoom: 1.35, pos: '72% 38%' },
    ],
    variants: [
      { id: 'v1', label: 'Black · 44 mm', hex: '#111827', stock: 3, costDelta: 0 },
      { id: 'v2', label: 'Maroon · 44 mm', hex: '#800020', stock: 0, costDelta: 0.2 },
      { id: 'v3', label: 'Blue · 40 mm', hex: '#1E3A8A', stock: 12, costDelta: 0 },
    ],
    highlights: [
      'Cheapest verified unit cost in the wearable category at $4.90',
      'High impulse volume on eBay — but price war is brutal below $20',
      'Branded retail box fails Amazon packaging policy without a repack',
    ],
    specs: [
      ['Display', '1.47" TFT · 172 × 320'],
      ['Sensors', 'Heart rate, SpO2, accelerometer'],
      ['Battery', '7-day typical use · magnetic charger'],
      ['In the box', 'Band, charger, branded retail box'],
      ['Certification', 'CE · RoHS · no FCC filing'],
    ],
    weight: '96 g',
    leadTime: '4–6 days · prep repack required',
    demand: {
      score: 64,
      velocity: '2,260+ units sold · mostly eBay UK in 30 days',
      trend: '+18%',
      saturation: 'High — 40+ sellers undercutting',
      note: 'Steady but price-led demand. Profit only works with a bundle or a repack.',
    },
    market: { avg: 21.4, high: 34.99, low: 12.99, bestOn: 'eBay UK & Amazon IN' },
    regions: [
      { name: 'United Kingdom', pct: 29 },
      { name: 'India', pct: 22 },
      { name: 'United States', pct: 18 },
      { name: 'Canada', pct: 7 },
      { name: 'EU · DE / FR / NL', pct: 6 },
    ],
    demandTrend: series(56, 64, 5),
    priceTrend: series(24.4, 21.4, 0.5, 2),
    audit: [
      'Branded retail box — fails blind-shipping policy',
      'Supplier invoice included by default',
      'No live stock API · manual sync only',
      'Dispute rate 2.6% · above the 1% marketplace threshold',
      'Only 15 units available — zero-cancellation buffer triggered',
    ],
  },
  {
    id: '4',
    name: 'Silicone Kitchen Utensil 12-Piece Set',
    sku: 'KIT-UTENSIL-12',
    category: 'Kitchen & Home',
    supplier: 'AliExpress · HomeEase',
    supplierRating: 4.6,
    supplierOrders: '9,300',
    supplierYears: 5,
    badge: 'safe',
    cost: 7.2,
    price: 32.0,
    shipping: 3.4,
    stock: 640,
    sanitized: 2,
    origin: { hub: 'IndiaMART', country: 'India', lang: 'en' },
    listedAt: '2025-09-30',
    active: true,
    channels: [
      { marketplace: 'Amazon US', currency: 'USD', price: 32.0, units: 110 },
      { marketplace: 'Etsy', currency: 'USD', price: 36.0, units: 74 },
      { marketplace: 'Amazon UK', currency: 'GBP', price: 29.99, units: 40 },
    ],
    image: '/products/utensils.jpg',
    gallery: [
      { src: '/products/utensils.jpg', label: 'Front · full set', zoom: 1, pos: '50% 50%' },
      { src: '/products/utensils.jpg', label: 'Detail · handle & head', zoom: 1.6, pos: '34% 66%' },
      { src: '/products/utensils.jpg', label: 'Angle · fanned layout', zoom: 1.25, pos: '64% 40%' },
    ],
    variants: [
      { id: 'v1', label: 'Charcoal / Maroon', hex: '#800020', stock: 640, costDelta: 0 },
      { id: 'v2', label: 'Sand / Walnut', hex: '#C2A27A', stock: 233, costDelta: 0.8 },
    ],
    highlights: [
      '12 pieces at a $7.20 landed cost — the strongest bundle anchor in the catalog',
      'Heat-safe to 230°C, dishwasher tested, no plastic taste complaints',
      'Etsy and Amazon US buyers pay $32–$48 for the same set',
    ],
    specs: [
      ['Pieces', '12 · spatula, spoon, ladle, whisk, tongs, turner + hooks'],
      ['Material', 'Food-grade silicone over stainless core'],
      ['Heat resistance', '230°C / 446°F'],
      ['In the box', '12 utensils, blind-safe sleeve'],
      ['Certification', 'FDA food-contact · LFGB · BPA-free'],
    ],
    weight: '780 g',
    leadTime: '3–5 days to SafeDropship hub',
    demand: {
      score: 79,
      velocity: '2,980+ units sold across Amazon US & Etsy in 30 days',
      trend: '+57%',
      saturation: 'Low Competition — Easy to Rank',
      note: 'Q4 kitchen gifting season is lifting both search volume and basket size.',
    },
    market: { avg: 36.5, high: 48.0, low: 24.5, bestOn: 'Amazon US & Etsy' },
    regions: [
      { name: 'United States', pct: 36 },
      { name: 'United Kingdom', pct: 14 },
      { name: 'Canada', pct: 10 },
      { name: 'EU · DE / FR / NL', pct: 9 },
      { name: 'India', pct: 5 },
    ],
    demandTrend: series(52, 100, 3),
    priceTrend: series(33.1, 36.5, 0.6, 2),
    audit: [
      'No supplier logo on any utensil',
      'No invoice or price sheet inside the parcel',
      'Blind-safe sleeve replaces the branded bag',
      'Live stock API connected · refreshes every 15 min',
      'Dispute rate 0.6% · well inside threshold',
    ],
  },
  {
    id: '5',
    name: '12-in-1 USB-C Docking Station',
    sku: 'DOCK-12IN1',
    category: 'Computing & Office',
    supplier: 'Shenzhen VoltTech Factory',
    supplierRating: 4.8,
    supplierOrders: '16,200',
    supplierYears: 9,
    badge: 'safe',
    cost: 28.4,
    price: 89.0,
    shipping: 4.6,
    stock: 176,
    sanitized: 1,
    origin: { hub: '1688', country: 'China', lang: 'zh' },
    listedAt: '2025-06-21',
    active: true,
    channels: [
      { marketplace: 'Amazon US', currency: 'USD', price: 94.5, units: 48 },
      { marketplace: 'Walmart', currency: 'USD', price: 99.0, units: 26 },
      { marketplace: 'Amazon UK', currency: 'GBP', price: 79.99, units: 18 },
    ],
    translation: {
      lang: 'zh',
      originalTitle: '12 合 1 USB-C 扩展坞 双 4K60Hz',
      originalDescription: '双 HDMI 4K@60Hz、DP1.4、千兆网口、100W PD 供电，CNC 铝合金外壳。',
      originalVariants: ['深空灰 12 合 1', '银色 12 合 1', '灰色 9 合 1'],
      engine: 'SafeDropship English Lock · v4.2',
    },
    image: '/products/docking-station.jpg',
    gallery: [
      { src: '/products/docking-station.jpg', label: 'Front · studio', zoom: 1, pos: '50% 50%' },
      { src: '/products/docking-station.jpg', label: 'Detail · port array', zoom: 1.7, pos: '40% 58%' },
      { src: '/products/docking-station.jpg', label: 'Angle · cable & body', zoom: 1.28, pos: '70% 44%' },
    ],
    variants: [
      { id: 'v1', label: 'Space Grey · 12-in-1', hex: '#334155', stock: 176, costDelta: 0 },
      { id: 'v2', label: 'Silver · 12-in-1', hex: '#CBD5E1', stock: 64, costDelta: 0 },
      { id: 'v3', label: 'Grey · 9-in-1 (entry)', hex: '#475569', stock: 210, costDelta: -4.8 },
    ],
    highlights: [
      'Dual 4K@60Hz output — the exact spec remote workers search for',
      'Only 9 verified sellers hold this SKU, so buy-box control is realistic',
      'High-ticket order value makes every satisfied buyer worth 3 low-ticket sales',
    ],
    specs: [
      ['Ports', '2 × HDMI 4K60, DP 1.4, 3 × USB-A, USB-C PD 100W, SD/microSD, RJ45, 3.5 mm'],
      ['Power delivery', '100W pass-through to host laptop'],
      ['Housing', 'CNC aluminium, detachable 20 cm cable'],
      ['In the box', 'Dock, cable, blind-safe quick-start card'],
      ['Certification', 'CE · FCC · RoHS · DisplayLink certified'],
    ],
    weight: '342 g',
    leadTime: '2–4 days to SafeDropship hub',
    demand: {
      score: 81,
      velocity: '1,480+ units sold across Amazon US & Walmart in 30 days',
      trend: '+41%',
      saturation: 'Medium — premium niche, few sellers',
      note: 'Return-to-office and hybrid setups keep high-ticket accessory demand durable.',
    },
    market: { avg: 94.5, high: 129.99, low: 69.0, bestOn: 'Amazon US & Walmart' },
    regions: [
      { name: 'United States', pct: 42 },
      { name: 'United Kingdom', pct: 13 },
      { name: 'Canada', pct: 11 },
      { name: 'EU · DE / FR / NL', pct: 10 },
      { name: 'India', pct: 6 },
    ],
    demandTrend: series(60, 100, 2),
    priceTrend: series(89.8, 94.5, 1.1, 2),
    audit: [
      'No manufacturer logo on dock or cable',
      'No invoice or warranty card pointing to the factory',
      'Double-boxed with anti-static wrap',
      'Live stock API connected · refreshes every 15 min',
      'Dispute rate 0.3% · best in the catalog',
    ],
  },
]

export function getProduct(id: string): Product | undefined {
  return catalog.find(p => p.id === id)
}

export function addProduct(product: Product) {
  catalog.unshift(product)
}

export function updateProduct(id: string, patch: Partial<Product>) {
  const index = catalog.findIndex(p => p.id === id)
  if (index >= 0) catalog[index] = { ...catalog[index], ...patch }
}

export type ImportSourceProfile = {
  hub: OriginHub
  country: string
  lang: SourceLang
  nativeTitle: string
  nativeDescription: string
  nativeVariants: string[]
  englishTitle: string
}

export const importSources = [
  '1688', 'Taobao', 'Tmall', 'Gmarket Korea', 'Coupang', 'Qoo10', 'Rakuten Japan',
  'AliExpress', 'Alibaba', 'CJ Dropshipping', 'IndiaMART',
]

export const sourceProfiles: Record<string, ImportSourceProfile> = {
  '1688': {
    hub: '1688', country: 'China', lang: 'zh',
    nativeTitle: '磁吸折叠无线充电支架 15W 铝合金',
    nativeDescription: '铝合金折叠支架，磁吸 15W 快充，支持 iPhone 与安卓设备，随附 Type-C 数据线。',
    nativeVariants: ['哑光黑', '珍珠白', '午夜蓝'],
    englishTitle: 'Magnetic Foldable Wireless Charging Stand · 15W Aluminium',
  },
  Taobao: {
    hub: 'Taobao', country: 'China', lang: 'zh',
    nativeTitle: '便携式电动榨汁杯 400ml USB 充电',
    nativeDescription: '六叶不锈钢刀头，USB-C 充电，单次充电可榨 18 杯，食品级 Tritan 杯体。',
    nativeVariants: ['樱花粉', '奶油白'],
    englishTitle: 'Portable Electric Juicer Cup · 400 ml USB Rechargeable',
  },
  Tmall: {
    hub: 'Tmall', country: 'China', lang: 'zh',
    nativeTitle: '智能颈椎按摩仪 热敷脉冲',
    nativeDescription: '石墨烯热敷，六种按摩模式，Type-C 充电，净重仅 128g。',
    nativeVariants: ['云雾白', '曜石黑'],
    englishTitle: 'Smart Neck Massager · Graphene Heat & Pulse Therapy',
  },
  'Gmarket Korea': {
    hub: 'Gmarket', country: 'South Korea', lang: 'ko',
    nativeTitle: '휴대용 목 마사지기 무선 온열',
    nativeDescription: '무선 온열 목 마사지기, 6단계 진동, USB-C 충전, 128g 초경량 디자인.',
    nativeVariants: ['화이트', '차콜'],
    englishTitle: 'Portable Neck Massager · Cordless Heat Therapy',
  },
  Coupang: {
    hub: 'Coupang', country: 'South Korea', lang: 'ko',
    nativeTitle: '미니 가습기 무소음 300ml',
    nativeDescription: '무소음 초음파 가습기, 300ml 대용량, USB 전원, 자동 전원 차단 기능.',
    nativeVariants: ['민트', '아이보리'],
    englishTitle: 'Mini Humidifier · Silent 300 ml Ultrasonic',
  },
  Qoo10: {
    hub: 'Qoo10', country: 'Japan', lang: 'ja',
    nativeTitle: '卓上ミニ加湿器 静音 USB',
    nativeDescription: '静音超音波加湿器、300ml、USB給電、空焚き防止機能付き。',
    nativeVariants: ['ホワイト', 'ブラック'],
    englishTitle: 'Desktop Mini Humidifier · Silent USB',
  },
  'Rakuten Japan': {
    hub: 'Rakuten', country: 'Japan', lang: 'ja',
    nativeTitle: 'コードレススティック掃除機 軽量',
    nativeDescription: '軽量1.2kg、吸引力12000Pa、USB-C充電、HEPAフィルター搭載。',
    nativeVariants: ['パールホワイト', 'マットブラック'],
    englishTitle: 'Cordless Stick Vacuum · Lightweight 12 kPa',
  },
  AliExpress: {
    hub: 'AliExpress', country: 'China', lang: 'zh',
    nativeTitle: '无线蓝牙耳机 主动降噪',
    nativeDescription: '主动降噪蓝牙耳机，30 小时续航，IPX5 防水，附充电盒。',
    nativeVariants: ['星空黑', '月光白'],
    englishTitle: 'Wireless Bluetooth Earbuds · Active Noise Cancelling',
  },
  Alibaba: {
    hub: 'Alibaba', country: 'China', lang: 'zh',
    nativeTitle: 'OEM 定制不锈钢保温杯',
    nativeDescription: '304 不锈钢双层真空保温杯，500ml，可定制 Logo 与包装。',
    nativeVariants: ['银色', '哑光黑'],
    englishTitle: 'OEM Custom Stainless Steel Tumbler · 500 ml',
  },
  'CJ Dropshipping': {
    hub: 'CJ Dropshipping', country: 'China', lang: 'zh',
    nativeTitle: '多功能厨房收纳架',
    nativeDescription: '免打孔厨房收纳架，碳钢烤漆，承重 15kg，适配 95% 橱柜。',
    nativeVariants: ['磨砂黑', '象牙白'],
    englishTitle: 'Multi-Function Kitchen Storage Rack · No-Drill',
  },
  IndiaMART: {
    hub: 'IndiaMART', country: 'India', lang: 'en',
    nativeTitle: 'Silicone Kitchen Utensil Set · Private Label',
    nativeDescription: 'Food-grade silicone utensil set, 12 pieces, LFGB tested, private-label ready.',
    nativeVariants: ['Charcoal', 'Sand'],
    englishTitle: 'Silicone Kitchen Utensil Set · Private Label 12-Piece',
  },
}

export function createImportedProduct(source: string, badge: SafetyBadge): Product {
  const suffix = Math.floor(Math.random() * 9000 + 1000)
  const profile = sourceProfiles[source] ?? sourceProfiles.AliExpress
  return {
    id: `imp-${Date.now()}`,
    name: profile.englishTitle,
    sku: `IMP-${suffix}`,
    category: `Freshly imported · ${profile.hub} ${profile.country}`,
    supplier: `${profile.hub} · ${profile.country} verified factory`,
    supplierRating: 4.5,
    supplierOrders: '—',
    supplierYears: 3,
    badge,
    cost: 5.5,
    price: 27.9,
    shipping: 2.6,
    stock: 320,
    sanitized: badge === 'safe' ? 4 : 0,
    origin: { hub: profile.hub, country: profile.country, lang: profile.lang },
    listedAt: new Date().toISOString().slice(0, 10),
    active: true,
    channels: [{ marketplace: 'Amazon US', currency: 'USD', price: 27.9, units: 0 }],
    translation: profile.lang === 'en'
      ? undefined
      : {
          lang: profile.lang as Exclude<SourceLang, 'en'>,
          originalTitle: profile.nativeTitle,
          originalDescription: profile.nativeDescription,
          originalVariants: profile.nativeVariants,
          engine: 'SafeDropship English Lock · v4.2',
        },
    gallery: [],
    variants: [
      { id: 'v1', label: 'Default colour', hex: '#1E3A8A', stock: 320, costDelta: 0 },
      { id: 'v2', label: 'Second colourway', hex: '#800020', stock: 96, costDelta: 0.5 },
    ],
    highlights: [
      `Auto-translated from ${langLabel[profile.lang]} into clean, natural English — no source text reaches your listing`,
      'Supplier packaging audited before publish',
      'Market demand modelled from the last 30 days of marketplace data',
    ],
    specs: [
      ['Sourcing hub', `${profile.hub} · ${profile.country}`],
      ['Translation', profile.lang === 'en' ? 'Original listing already in English' : `${langLabel[profile.lang]} → English · English Lock`],
      ['Import method', 'Chrome extension · native record'],
      ['Stock sync', 'Every 15 min via SafeDropship cloud'],
      ['Packaging', badge === 'safe' ? 'Blind-safe confirmed' : 'Repack required'],
    ],
    weight: '—',
    leadTime: '3–6 days to SafeDropship hub',
    demand: {
      score: 71,
      velocity: '1,120+ units sold across Amazon & Shopify in 30 days',
      trend: '+36%',
      saturation: 'Medium — new listing, ranking room available',
      note: 'Freshly imported SKU: demand modelled from the source listing history.',
    },
    market: { avg: 31.4, high: 42.99, low: 22.1, bestOn: 'Amazon US & Shopify' },
    regions: [
      { name: 'United States', pct: 33 },
      { name: 'United Kingdom', pct: 14 },
      { name: 'Canada', pct: 9 },
      { name: 'India', pct: 8 },
      { name: 'EU · DE / FR / NL', pct: 7 },
    ],
    demandTrend: series(48, 71, 6),
    priceTrend: series(29.8, 31.4, 0.6, 2),
    audit: badge === 'safe'
      ? [
          'AI sanitizer removed 4 restricted terms',
          'Blind-safe packaging confirmed by supplier',
          'Live stock API connected',
        ]
      : [
          'Branded packaging detected — prep repack required',
          'Supplier logo present on listing images',
          'Manual stock sync until the API is verified',
        ],
  }
}

export function valueTier(price: number) {
  if (price >= 50) {
    return {
      key: 'high' as const,
      label: 'High-Value / High-Ticket',
      range: '$50+ · premium margin',
      cls: 'bg-maroon-700/25 text-maroon-500 border-maroon-600/50',
      reason: 'Premium ticket means $40–$60 net per unit, so a handful of sales a day covers ad spend. Fewer orders, higher trust, and prep routing protects high-value parcels.',
    }
  }
  if (price >= 20) {
    return {
      key: 'mid' as const,
      label: 'Mid-Value Sweet Spot',
      range: '$20 – $50',
      cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40',
      reason: 'The $20–$50 band converts on impulse without price resistance. A 2.5–3× markup still reads as fair retail, and CPA stays low enough for paid traffic.',
    }
  }
  return {
    key: 'low' as const,
    label: 'Low-Value / High-Volume Impulse Buy',
    range: 'Under $20',
    cls: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
    reason: 'Sub-$20 pricing only wins on volume: you need a 4–6× markup, ad CPA under $6, and bundles to lift basket value. Thin margins punish a single return.',
  }
}

export function demandLevel(score: number) {
  if (score >= 85) return { label: 'Exploding Demand', short: 'Exploding', cls: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/40', bar: 'from-emerald-500 to-emerald-300' }
  if (score >= 70) return { label: 'High Demand', short: 'High', cls: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/40', bar: 'from-emerald-600 to-emerald-400' }
  if (score >= 50) return { label: 'Steady', short: 'Steady', cls: 'text-amber-400 bg-amber-500/10 border-amber-500/40', bar: 'from-amber-500 to-amber-300' }
  return { label: 'Low / Saturated', short: 'Saturated', cls: 'text-red-400 bg-red-500/10 border-red-500/40', bar: 'from-red-600 to-red-400' }
}

/**
 * Builds a workspace product from a sourcing row — a live supplier search result
 * or an Import-by-URL result. Unlike the demo catalogue these start with no
 * marketplace history, so demand, region and trend figures stay at zero until
 * the listing is live and syncing.
 */
export function productFromSourced(input: {
  title: string
  supplierLabel: string
  hub?: string
  cost: number
  shipping?: number
  image?: string
  images?: string[]
  variants?: { label: string; price?: number }[]
  url?: string
  category?: string
}): Product {
  const hub = (input.hub ?? 'AliExpress') as OriginHub
  const sourceKey = importSources.includes(hub) ? hub : 'AliExpress'
  const base = createImportedProduct(sourceKey, 'prep')
  const cost = Math.max(0.01, Math.round((input.cost || base.cost) * 100) / 100)
  const shipping = input.shipping && input.shipping > 0 ? Math.round(input.shipping * 100) / 100 : base.shipping
  const price = Math.max(0.99, Math.round((cost * 3 + shipping + 3) * 100) / 100)
  const images = (input.images?.length ? input.images : input.image ? [input.image] : []).filter(Boolean)
  const palette = ['#1E3A8A', '#800020', '#0F766E', '#B45309', '#4C1D95']
  const variants = input.variants?.length
    ? input.variants.slice(0, 12).map((variant, index) => ({
        id: `v${index + 1}`,
        label: variant.label || `Variant ${index + 1}`,
        hex: palette[index % palette.length],
        stock: 0,
        costDelta: variant.price ? Math.max(0, Math.round((variant.price - cost) * 100) / 100) : 0,
      }))
    : base.variants.map(variant => ({ ...variant, stock: 0 }))

  return {
    ...base,
    id: `src-${Date.now().toString(36)}`,
    name: input.title.trim().slice(0, 120) || base.name,
    sku: `SRC-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    category: input.category?.trim() || `${hub} import`,
    supplier: input.supplierLabel,
    cost,
    price,
    shipping,
    stock: 0,
    image: images[0],
    gallery: images.map((src, index) => ({
      src,
      label: index === 0 ? 'Supplier photo · main' : `Supplier photo · ${index + 1}`,
      zoom: 1,
      pos: '50% 50%',
    })),
    variants,
    channels: [{ marketplace: 'Amazon US', currency: 'USD', price, units: 0 }],
    listedAt: new Date().toISOString().slice(0, 10),
    specs: [
      ['Source link', input.url || 'Imported from supplier search'],
      ...base.specs,
    ],
    demand: {
      score: 0,
      velocity: 'No marketplace history yet',
      trend: '—',
      saturation: 'Unknown until listed',
      note: 'Imported listing — demand scores appear once this SKU is live and syncing real orders.',
    },
    market: { avg: price, high: price, low: price, bestOn: 'Not listed yet' },
    regions: [],
    demandTrend: Array.from({ length: 30 }, () => 0),
    priceTrend: Array.from({ length: 30 }, () => price),
    audit: ['Imported listing — packaging audit pending'],
  }
}

export function netProfit(price: number, cost: number, shipping: number, prep: boolean) {
  const referral = price * 0.15
  const payment = price * 0.029 + 0.3
  const prepFee = prep ? 0.35 : 0
  const net = price - cost - referral - payment - shipping - prepFee
  return {
    referral,
    payment,
    prepFee,
    net,
    marginPct: price > 0 ? (net / price) * 100 : 0,
    fees: referral + payment + prepFee,
  }
}
