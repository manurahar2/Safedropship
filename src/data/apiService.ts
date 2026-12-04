import { catalog, type CurrencyCode, type Product, type Routing } from './products'
import { loadWorkspaceSnapshot, scheduleWorkspaceSync } from './workspaceSync'

/**
 * SafeDropship data layer.
 *
 * Every read and write in the workspace goes through this module, so no
 * component ever touches storage directly. State is mirrored to browser
 * localStorage for instant loads and to Cloud Firestore per account
 * (`users/{uid}/products`, `users/{uid}/orders`) so it follows the user across
 * devices — all mutations funnel through the single `commit()` point.
 */

const STORAGE_KEY = 'safedropship.state.v3'
export const STATE_VERSION = 3

export type Role = 'seller' | 'supplier' | 'prep'
export type Rounding = '.99' | '.95' | '$1'

export type PricingRule = {
  id: string
  name: string
  markupPct: number
  fixed: number
  rounding: Rounding
  shipping: number
}

export type StoreConnection = {
  id: string
  name: string
  region: string
  connected: boolean
  orders30d: number
}

export type OrderStage = 0 | 1 | 2 | 3

export type SupplierLang = 'zh' | 'ko' | 'ja' | 'en'
export type LockLang = Exclude<SupplierLang, 'en'>

export type ComplianceMessage = {
  at: string
  author: 'SafeDropship' | 'Supplier'
  lang: string
  text: string
}

export type BlindLock = {
  lang: LockLang
  nativeMessage: string
  englishMessage: string
  sentAt: string
  confirmedAt: string | null
  thread: ComplianceMessage[]
}

export type ShippingAddress = {
  name: string
  line1: string
  line2?: string
  city: string
  state?: string
  postal: string
  country: string
  phone?: string
}

export type Order = {
  id: string
  store: string
  customer: string
  product: string
  /** ISO timestamp of the real marketplace order; reporting buckets by this. */
  createdAt?: string
  supplier: string
  supplierLang: SupplierLang
  qty: number
  total: number
  stage: OrderStage
  tracking: string
  verified: boolean
  stockLow?: boolean
  lock?: BlindLock
  shipTo?: ShippingAddress
}

export const supplierLangLabel: Record<SupplierLang, string> = {
  zh: 'Simplified Chinese', ko: 'Korean', ja: 'Japanese', en: 'English',
}

export const complianceCopy: Record<LockLang, { native: string; english: string; confirmNative: string; confirmEnglish: string }> = {
  zh: {
    native: '跨境代发合规锁定：包裹内外请勿放入任何发票、收据、价格标签、促销单页或供应商品牌标识。仅使用 100% 无品牌的素色中性包装发货，外箱不得出现贵司名称或 Logo。',
    english: 'DROPSHIPPING COMPLIANCE LOCK: Do NOT include any invoice, price tag, promotional flyer, or supplier logo inside or outside the package. Ship in 100% plain, unbranded neutral packaging only.',
    confirmNative: '已确认：将按无品牌中性包装发货，包裹内外无发票、无价格标签、无宣传单、无 Logo。',
    confirmEnglish: 'Confirmed: shipping in unbranded neutral packaging with no invoice, price tag, flyer or logo inside or outside the parcel.',
  },
  ko: {
    native: '해외 배송 규정 준수 잠금: 소포 안팎에 송장, 영수증, 가격표, 홍보 전단, 공급업체 로고를 절대 넣지 마십시오. 100% 무브랜드 중립 포장으로만 발송하고 박스에 회사명이나 로고를 표기하지 마십시오.',
    english: 'DROPSHIPPING COMPLIANCE LOCK: Do NOT include any invoice, price tag, promotional flyer, or supplier logo inside or outside the package. Ship in 100% plain, unbranded neutral packaging only.',
    confirmNative: '확인했습니다: 무브랜드 중립 포장으로 발송하며 소포 안팎에 송장, 가격표, 전단, 로고가 없습니다.',
    confirmEnglish: 'Confirmed: shipping in unbranded neutral packaging with no invoice, price tag, flyer or logo inside or outside the parcel.',
  },
  ja: {
    native: '越境配送コンプライアンス・ロック：梱包の内外に請求書、領収書、価格タグ、販促チラシ、サプライヤーロゴを絶対に同梱しないでください。100% 無地・無ブランドの中立梱包のみで発送し、外箱に社名やロゴを表示しないでください。',
    english: 'DROPSHIPPING COMPLIANCE LOCK: Do NOT include any invoice, price tag, promotional flyer, or supplier logo inside or outside the package. Ship in 100% plain, unbranded neutral packaging only.',
    confirmNative: '確認しました：無地・無ブランドの中立梱包で発送し、梱包内外に請求書・価格タグ・チラシ・ロゴはありません。',
    confirmEnglish: 'Confirmed: shipping in unbranded neutral packaging with no invoice, price tag, flyer or logo inside or outside the parcel.',
  },
}

export function buildLock(lang: LockLang, sentAt: string, confirmedAt: string | null): BlindLock {
  const copy = complianceCopy[lang]
  const thread: ComplianceMessage[] = [
    { at: sentAt, author: 'SafeDropship', lang, text: copy.native },
    { at: sentAt, author: 'SafeDropship', lang: 'en', text: copy.english },
  ]
  if (confirmedAt) {
    thread.push({ at: confirmedAt, author: 'Supplier', lang, text: copy.confirmNative })
    thread.push({ at: confirmedAt, author: 'Supplier', lang: 'en', text: copy.confirmEnglish })
  }
  return { lang, nativeMessage: copy.native, englishMessage: copy.english, sentAt, confirmedAt, thread }
}

function withLock(order: Order, confirmed: boolean): Order {
  if (order.supplierLang === 'en' || order.lock) return order
  const at = new Date().toISOString()
  return { ...order, lock: buildLock(order.supplierLang, at, confirmed ? at : null) }
}

export type Mapping = {
  id: string
  storeProduct: string
  sku: string
  primary: string
  backup: string
  type: string
  markup: string
}

export type RfqStatus = 'Awaiting Quote' | 'Quote Sent' | 'Escrow Secured' | 'In Production' | 'Shipped'

export type Rfq = {
  id: string
  buyer: string
  product: string
  qty: number
  unitPrice: number
  kind: 'Dropship' | 'B2B'
  oem: boolean
  status: RfqStatus
}

export type CheckKey = 'license' | 'blind' | 'sla' | 'defect' | 'carrier'

export type Tier = { minQty: number; price: number }

export type SupplierListing = {
  id: string
  name: string
  sku: string
  origin: string
  category: string
  baseCost: number
  moq: number
  leadTime: string
  tiers: Tier[]
  checks: Record<CheckKey, boolean>
  createdAt: number
}

export type ParcelChecks = { invoice: boolean; branding: boolean; repacked: boolean }

export type InboundParcel = {
  id: string
  barcode: string
  supplier: string
  product: string
  orderId: string
  units: number
  receivedAt: string | null
  checks: ParcelChecks
  label: string | null
  destination: 'customer' | 'fba' | null
  dispatchedAt: string | null
}

export type Launch = {
  channels: string[]
  price: number
  shipping: number
  routing: Routing
  ruleId: string
  at: number
}

export type AuthSession = {
  name: string
  email: string
  role: Role
  company?: string
  since: number
}

export type AppSettings = {
  blind: boolean
  tracking: boolean
  buffer: boolean
  sanitizer: boolean
}

export type AppState = {
  version: number
  products: Product[]
  rules: PricingRule[]
  stores: StoreConnection[]
  orders: Order[]
  mappings: Mapping[]
  rfqs: Rfq[]
  listings: SupplierListing[]
  inbound: InboundParcel[]
  settings: AppSettings
  auth: AuthSession | null
  launches: Record<string, Launch>
}

export const verificationPoints: { key: CheckKey; label: string; detail: string }[] = [
  { key: 'license', label: 'Business License', detail: 'Uploaded, unexpired, and the registered entity matches the factory name.' },
  { key: 'blind', label: 'Blind-Shipping Agreement', detail: 'Signed: no logo, invoice, price sheet or promotional insert in any parcel.' },
  { key: 'sla', label: '<48h Dispatch SLA', detail: 'Committed dispatch window under 48 hours, measured on every order.' },
  { key: 'defect', label: 'Defect Rate <1.5%', detail: 'Buyer-reported defects over the last 90 days stay under 1.5%.' },
  { key: 'carrier', label: 'Valid Carrier Integration', detail: 'YunExpress / DHL / 4PX API connected and returning live scans.' },
]

export const emptyChecks = (): Record<CheckKey, boolean> => ({
  license: false, blind: false, sla: false, defect: false, carrier: false,
})

export function isVerified(listing: SupplierListing) {
  return verificationPoints.every(point => listing.checks[point.key])
}

export function ruleLabel(rule: PricingRule) {
  const fixed = rule.fixed > 0 ? ` + $${rule.fixed.toFixed(2)}` : ''
  return `${rule.name} · +${rule.markupPct}%${fixed} · ${rule.rounding} rounding`
}

export function applyRule(rule: PricingRule, cost: number) {
  const raw = cost * (1 + rule.markupPct / 100) + rule.fixed
  const price =
    rule.rounding === '.99'
      ? Math.floor(raw) + 0.99
      : rule.rounding === '.95'
        ? Math.floor(raw) + 0.95
        : Math.ceil(raw)
  return { price: Math.max(0.99, price), shipping: rule.shipping }
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export const seedMappings: Mapping[] = [
  { id: 'map-1', storeProduct: 'Magnetic Wireless Charging Stand', sku: 'CHG-STAND-BLK', primary: 'Shenzhen VoltTech Factory', backup: 'CJ Direct · Yiwu Hub', type: 'Standard', markup: 'Standard markup · +150%' },
  { id: 'map-2', storeProduct: 'Portable Blender Pro 400ml', sku: 'BLND-PRO-400', primary: 'CJ Direct · Yiwu Hub', backup: 'AliExpress · HomeEase', type: 'BOGO', markup: 'Impulse markup · +240%' },
  { id: 'map-3', storeProduct: 'Silicone Kitchen Utensil 12-Piece Set', sku: 'KIT-UTENSIL-12', primary: 'AliExpress · HomeEase', backup: '1688 · HomeLife Factory', type: '3-Pack Bundle', markup: 'High-ticket markup · +190%' },
]

/**
 * A brand-new account starts empty: no orders, no revenue, no supplier quotes,
 * no inbound parcels and no store connections. The product catalogue ships as
 * reference content — every order-driven number is derived from the account's
 * real Firestore data, so KPIs read $0.00 / 0 until a real order exists.
 */
export function seedState(): AppState {
  return {
    version: STATE_VERSION,
    products: clone(catalog).map(product => ({
      ...product,
      channels: product.channels.map(channel => ({ ...channel, units: 0 })),
    })),
    rules: [
      { id: 'r1', name: 'Standard markup', markupPct: 150, fixed: 1, rounding: '.99', shipping: 2.4 },
      { id: 'r2', name: 'High-ticket markup', markupPct: 190, fixed: 4, rounding: '.99', shipping: 4.6 },
      { id: 'r3', name: 'Impulse-volume markup', markupPct: 240, fixed: 0, rounding: '$1', shipping: 2.2 },
    ],
    stores: [
      { id: 'amz-us', name: 'Amazon US', region: 'North America', connected: false, orders30d: 0 },
      { id: 'amz-uk', name: 'Amazon UK', region: 'United Kingdom', connected: false, orders30d: 0 },
      { id: 'amz-in', name: 'Amazon IN', region: 'India', connected: false, orders30d: 0 },
      { id: 'flipkart', name: 'Flipkart', region: 'India', connected: false, orders30d: 0 },
      { id: 'shopify', name: 'Shopify Store', region: 'Global', connected: false, orders30d: 0 },
      { id: 'ebay-uk', name: 'eBay UK', region: 'United Kingdom', connected: false, orders30d: 0 },
    ],
    orders: [],
    mappings: [],
    rfqs: [],
    listings: [],
    inbound: [],
    settings: { blind: true, tracking: true, buffer: true, sanitizer: true },
    auth: null,
    launches: {},
  }
}

function readPersisted(): AppState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AppState
    if (!parsed || parsed.version !== STATE_VERSION) return null
    return {
      ...parsed,
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
    }
  } catch {
    return null
  }
}

function writePersisted(next: AppState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* storage disabled or full — the in-memory state still drives the session */
  }
}

const persistedState = typeof window === 'undefined' ? null : readPersisted()
let state: AppState = persistedState ?? seedState()

// Write the seeded snapshot on first visit so the workspace is durable from the start.
if (typeof window !== 'undefined' && !persistedState) writePersisted(state)

const listeners = new Set<() => void>()

function commit(updater: (current: AppState) => AppState) {
  state = updater(state)
  writePersisted(state)
  scheduleWorkspaceSync(state.products, state.orders)
  listeners.forEach(listener => listener())
}

/**
 * Restores the signed-in account's products and orders from Firestore. Called
 * once a session is confirmed; a brand-new account keeps the seeded demo data.
 */
export async function syncWorkspaceFromCloud(): Promise<void> {
  if (typeof window === 'undefined') return
  const remote = await loadWorkspaceSnapshot<Product, Order>()
  if (!remote) return
  const hasRemote = remote.products.length > 0 || remote.orders.length > 0
  if (!hasRemote) {
    // First sign-in on this account: publish the current workspace so it is durable.
    scheduleWorkspaceSync(state.products, state.orders)
    return
  }
  const nextProducts = remote.products.length > 0 ? remote.products : state.products
  const nextOrders = remote.orders.length > 0 ? remote.orders : state.orders
  if (JSON.stringify(nextProducts) === JSON.stringify(state.products) && JSON.stringify(nextOrders) === JSON.stringify(state.orders)) return
  commit(current => ({ ...current, products: nextProducts, orders: nextOrders }))
}

const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36).toUpperCase()}`

export const apiService = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },

  getState(): AppState {
    return state
  },

  reset() {
    // Back to a clean, zeroed workspace (no orders, no revenue) with the account still signed in.
    state = { ...seedState(), auth: state.auth }
    writePersisted(state)
    listeners.forEach(listener => listener())
  },

  products: {
    list: () => state.products,
    byId: (id: string) => state.products.find(product => product.id === id),
    create(product: Product) {
      commit(current => ({ ...current, products: [product, ...current.products] }))
      return product
    },
    update(id: string, patch: Partial<Product>) {
      commit(current => ({
        ...current,
        products: current.products.map(product => (product.id === id ? { ...product, ...patch } : product)),
      }))
    },
    cloneToStores(id: string, marketplaces: string[], price?: number) {
      const product = state.products.find(item => item.id === id)
      if (!product) return []
      const existing = new Set(product.channels.map(channel => channel.marketplace))
      const additions = marketplaces
        .filter(marketplace => !existing.has(marketplace))
        .map(marketplace => ({
          marketplace,
          currency: 'USD' as CurrencyCode,
          price: price ?? product.price,
          units: 0,
        }))
      if (additions.length === 0) return []
      commit(current => ({
        ...current,
        products: current.products.map(item =>
          item.id === id ? { ...item, channels: [...item.channels, ...additions] } : item,
        ),
      }))
      return additions.map(addition => addition.marketplace)
    },
    launch(id: string, launch: Omit<Launch, 'at'>) {
      commit(current => ({
        ...current,
        products: current.products.map(product =>
          product.id === id ? { ...product, price: launch.price, shipping: launch.shipping } : product,
        ),
        launches: { ...current.launches, [id]: { ...launch, at: Date.now() } },
      }))
    },
    launches: () => state.launches,
  },

  rules: {
    list: () => state.rules,
    create(rule: Omit<PricingRule, 'id'>) {
      const created = { ...rule, id: nextId('rule') }
      commit(current => ({ ...current, rules: [...current.rules, created] }))
      return created
    },
    update(id: string, patch: Partial<PricingRule>) {
      commit(current => ({
        ...current,
        rules: current.rules.map(rule => (rule.id === id ? { ...rule, ...patch } : rule)),
      }))
    },
    remove(id: string) {
      commit(current => ({ ...current, rules: current.rules.filter(rule => rule.id !== id) }))
    },
  },

  stores: {
    list: () => state.stores,
    toggle(id: string) {
      commit(current => ({
        ...current,
        stores: current.stores.map(store =>
          store.id === id ? { ...store, connected: !store.connected } : store,
        ),
      }))
    },
  },

  orders: {
    list: () => state.orders,
    advance(id: string) {
      commit(current => ({
        ...current,
        orders: current.orders.map(order => {
          if (order.id !== id) return order
          if (order.stage === 1 && !order.verified) return order
          return { ...order, stage: Math.min(3, order.stage + 1) as OrderStage }
        }),
      }))
    },
    verify(id: string) {
      commit(current => ({
        ...current,
        orders: current.orders.map(order =>
          order.id === id ? { ...withLock(order, true), verified: true, stage: 2 } : order,
        ),
      }))
    },
    sendBlindLock(id: string) {
      const order = state.orders.find(item => item.id === id)
      if (!order || order.supplierLang === 'en') return null
      const lock = buildLock(order.supplierLang, new Date().toISOString(), null)
      commit(current => ({
        ...current,
        orders: current.orders.map(item => (item.id === id ? { ...item, lock } : item)),
      }))
      return lock
    },
    confirmBlindLock(id: string) {
      const order = state.orders.find(item => item.id === id)
      if (!order || !order.lock || order.lock.confirmedAt) return null
      const lock = buildLock(order.lock.lang, order.lock.sentAt, new Date().toISOString())
      commit(current => ({
        ...current,
        orders: current.orders.map(item => (item.id === id ? { ...item, lock } : item)),
      }))
      return lock
    },
    dispatch(id: string, tracking: string) {
      commit(current => ({
        ...current,
        orders: current.orders.map(order =>
          order.id === id ? { ...withLock(order, true), tracking, stage: 1, verified: false } : order,
        ),
        inbound: current.inbound.map(parcel =>
          parcel.orderId === id && !parcel.receivedAt
            ? { ...parcel, receivedAt: new Date().toISOString() }
            : parcel,
        ),
      }))
      return tracking
    },
  },

  mappings: {
    list: () => state.mappings,
    create(mapping: Omit<Mapping, 'id'>) {
      const created = { ...mapping, id: nextId('map') }
      commit(current => ({ ...current, mappings: [...current.mappings, created] }))
      return created
    },
  },

  rfqs: {
    list: () => state.rfqs,
    create(rfq: Omit<Rfq, 'id'>) {
      const created = { ...rfq, id: `RFQ-${2213 + state.rfqs.length}` }
      commit(current => ({ ...current, rfqs: [created, ...current.rfqs] }))
      return created
    },
    setStatus(id: string, status: RfqStatus) {
      commit(current => ({
        ...current,
        rfqs: current.rfqs.map(rfq => (rfq.id === id ? { ...rfq, status } : rfq)),
      }))
    },
  },

  listings: {
    list: () => state.listings,
    create(listing: Omit<SupplierListing, 'id' | 'createdAt'>) {
      const created: SupplierListing = { ...listing, id: nextId('LST'), createdAt: Date.now() }
      commit(current => ({ ...current, listings: [created, ...current.listings] }))
      return created
    },
    setCheck(id: string, key: CheckKey, value: boolean) {
      commit(current => ({
        ...current,
        listings: current.listings.map(listing =>
          listing.id === id ? { ...listing, checks: { ...listing.checks, [key]: value } } : listing,
        ),
      }))
    },
    remove(id: string) {
      commit(current => ({ ...current, listings: current.listings.filter(listing => listing.id !== id) }))
    },
  },

  inbound: {
    list: () => state.inbound,
    scan(rawBarcode: string): 'received' | 'already' | 'unknown' {
      const barcode = rawBarcode.trim().toUpperCase()
      const parcel = state.inbound.find(item => item.barcode.toUpperCase() === barcode || item.id.toUpperCase() === barcode)
      if (!parcel) return 'unknown'
      if (parcel.receivedAt) return 'already'
      commit(current => ({
        ...current,
        inbound: current.inbound.map(item =>
          item.id === parcel.id ? { ...item, receivedAt: new Date().toISOString() } : item,
        ),
      }))
      return 'received'
    },
    setCheck(id: string, key: keyof ParcelChecks, value: boolean) {
      commit(current => ({
        ...current,
        inbound: current.inbound.map(parcel =>
          parcel.id === id ? { ...parcel, checks: { ...parcel.checks, [key]: value } } : parcel,
        ),
      }))
    },
    label(id: string) {
      const parcel = state.inbound.find(item => item.id === id)
      if (!parcel) return null
      const label = parcel.label ?? `BS-${Math.floor(Math.random() * 9_000_000 + 1_000_000)}`
      commit(current => ({
        ...current,
        inbound: current.inbound.map(item => (item.id === id ? { ...item, label } : item)),
      }))
      return label
    },
    dispatch(id: string, destination: 'customer' | 'fba') {
      const parcel = state.inbound.find(item => item.id === id)
      if (!parcel) return null
      const label = parcel.label ?? `BS-${Math.floor(Math.random() * 9_000_000 + 1_000_000)}`
      commit(current => ({
        ...current,
        inbound: current.inbound.map(item =>
          item.id === id
            ? { ...item, label, destination, dispatchedAt: new Date().toISOString() }
            : item,
        ),
        orders: current.orders.map(order =>
          order.id === parcel.orderId ? { ...order, tracking: label, verified: true, stage: 2 } : order,
        ),
      }))
      return label
    },
  },

  settings: {
    get: () => state.settings,
    toggle(key: keyof AppSettings) {
      commit(current => ({
        ...current,
        settings: { ...current.settings, [key]: !current.settings[key] },
      }))
    },
  },

  auth: {
    session: () => state.auth,
    signIn(session: Omit<AuthSession, 'since'>) {
      commit(current => ({ ...current, auth: { ...session, since: Date.now() } }))
    },
    signOut() {
      commit(current => ({ ...current, auth: null }))
    },
  },
}
