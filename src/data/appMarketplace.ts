/**
 * The App Store catalogue: every Chinese marketplace, sourcing agent and
 * migration app SafeDropship sells against, plus how each one connects.
 *
 * Nothing here is a credential. `oauth` only says whether the supplier publishes
 * an official OAuth screen that this deployment may have keys for; the customer
 * never supplies a key either way.
 */

export type AppCategory = 'china-direct' | 'agents' | 'migration'

export type SupplierFeed = 'aliexpress' | '1688' | 'alibaba' | 'cj' | 'dsers'

export type MarketplaceApp = {
  id: string
  name: string
  category: AppCategory
  desc: string
  /** Where the supplier ships from / to, shown on the card. */
  regions: string
  color: string
  initial: string
  /** Official sign-in page opened in the authorization bridge. */
  loginUrl: string
  /** The supplier publishes an official OAuth consent flow. */
  oauth: boolean
  /** Which sourcing adapter answers searches for this supplier, if any. */
  feed?: SupplierFeed
}

export const APP_CATEGORIES: { id: 'all' | AppCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'china-direct', label: 'China Direct & Wholesale' },
  { id: 'agents', label: 'Dropshipping Agents' },
  { id: 'migration', label: 'Store Migration' },
]

export const MARKETPLACE_APPS: MarketplaceApp[] = [
  /* ------------------------------------------ Core China marketplaces */
  {
    id: 'aliexpress', name: 'AliExpress', category: 'china-direct', oauth: true, feed: 'aliexpress',
    desc: 'Affiliate product API, ePacket lanes and order sync for the largest China retail marketplace.',
    regions: 'Ships worldwide · China', color: '#E62E04', initial: 'AE',
    loginUrl: 'https://login.aliexpress.com/',
  },
  {
    id: '1688', name: '1688', category: 'china-direct', oauth: true, feed: '1688',
    desc: "Alibaba's domestic wholesale platform — factory-direct pricing, MOQ tiers and Chinese invoices.",
    regions: 'China domestic · consolidators', color: '#FF6A00', initial: '16',
    loginUrl: 'https://login.1688.com/member/signin.htm',
  },
  {
    id: 'alibaba', name: 'Alibaba', category: 'china-direct', oauth: true, feed: 'alibaba',
    desc: 'Global wholesale sourcing with verified suppliers, trade assurance and supplier chat.',
    regions: 'Ships worldwide · China', color: '#FF6A00', initial: 'AB',
    loginUrl: 'https://login.alibaba.com/',
  },
  {
    id: 'taobao', name: 'Taobao', category: 'china-direct', oauth: false, feed: '1688',
    desc: 'Consumer marketplace for domestic China pricing — the fastest way to read true local retail cost.',
    regions: 'China domestic', color: '#FF5000', initial: 'TB',
    loginUrl: 'https://login.taobao.com/',
  },
  {
    id: 'tmall', name: 'Tmall', category: 'china-direct', oauth: false, feed: '1688',
    desc: 'Brand flagship stores on Alibaba — best for official packaging and branded variants.',
    regions: 'China domestic', color: '#E11D48', initial: 'TM',
    loginUrl: 'https://login.tmall.com/',
  },
  {
    id: 'dhgate', name: 'DHgate', category: 'china-direct', oauth: true,
    desc: 'Small-B2B wholesale with low MOQs, escrow payments and ePacket-friendly shipping.',
    regions: 'Ships worldwide · China', color: '#1D4ED8', initial: 'DH',
    loginUrl: 'https://www.dhgate.com/wholesale/',
  },
  {
    id: 'temu', name: 'Temu', category: 'china-direct', oauth: false,
    desc: 'Ultra-low-cost consumer goods. Price research and product discovery for fast movers.',
    regions: 'Ships worldwide · China', color: '#FB7701', initial: 'TE',
    loginUrl: 'https://www.temu.com/login.html',
  },
  {
    id: 'pinduoduo', name: 'Pinduoduo', category: 'china-direct', oauth: false,
    desc: 'Group-buy pricing that reveals the floor cost of high-volume commodity items.',
    regions: 'China domestic', color: '#E02E24', initial: 'PD',
    loginUrl: 'https://mobile.yangkeduo.com/login.html',
  },
  {
    id: 'banggood', name: 'Banggood', category: 'china-direct', oauth: false,
    desc: 'Electronics, gadgets and tools with EU/US warehouses and tracked fulfilment.',
    regions: 'EU · US · China warehouses', color: '#F97316', initial: 'BG',
    loginUrl: 'https://www.banggood.com/login.html',
  },
  {
    id: 'made-in-china', name: 'Made-in-China', category: 'china-direct', oauth: false,
    desc: 'Verified manufacturers and OEM factories for private-label production runs.',
    regions: 'China factories · global export', color: '#0F766E', initial: 'MC',
    loginUrl: 'https://login.made-in-china.com/',
  },
  {
    id: 'yiwugo', name: 'Yiwugo', category: 'china-direct', oauth: false,
    desc: 'Yiwu wholesale market — accessories, home, crafts and seasonal novelties in bulk.',
    regions: 'China · Yiwu market', color: '#B91C1C', initial: 'YW',
    loginUrl: 'https://www.yiwugo.com/',
  },
  {
    id: 'global-sources', name: 'Global Sources', category: 'china-direct', oauth: false,
    desc: 'Trade-show verified Chinese suppliers with audited factories and export documentation.',
    regions: 'China · Hong Kong export', color: '#1E40AF', initial: 'GS',
    loginUrl: 'https://www.globalsources.com/',
  },
  {
    id: 'chinabrands', name: 'Chinabrands', category: 'china-direct', oauth: false,
    desc: 'Branded China wholesale with dropship-ready stock and warehouse fulfilment.',
    regions: 'China · US · EU warehouses', color: '#7C3AED', initial: 'CB',
    loginUrl: 'https://www.chinabrands.com/',
  },

  /* ------------------------------------- Dropshipping agents & fulfilment */
  {
    id: 'cj', name: 'CJ Dropshipping', category: 'agents', oauth: true, feed: 'cj',
    desc: 'Product sourcing, POD, warehousing and blind-ship fulfilment with tracking API.',
    regions: 'China · US · EU warehouses', color: '#1E3A8A', initial: 'CJ',
    loginUrl: 'https://www.cjdropshipping.com/',
  },
  {
    id: 'wiio', name: 'Wiio', category: 'agents', oauth: false,
    desc: 'Fast China sourcing agent with quality checks, consolidation and branded packing.',
    regions: 'China · global forwarding', color: '#0EA5E9', initial: 'WI',
    loginUrl: 'https://www.wiio.com/',
  },
  {
    id: 'hypersku', name: 'HyperSKU', category: 'agents', oauth: false,
    desc: 'Automated fulfilment across multiple warehouses with inventory and tracking sync.',
    regions: 'China · US · EU fulfilment', color: '#2563EB', initial: 'HS',
    loginUrl: 'https://www.hypersku.com/',
  },
  {
    id: 'eprolo', name: 'EPROLO', category: 'agents', oauth: true,
    desc: 'Free sourcing, private labelling and blind dropship from Chinese factories.',
    regions: 'China · US · UK warehouses', color: '#16A34A', initial: 'EP',
    loginUrl: 'https://www.eprolo.com/',
  },
  {
    id: 'sourcinbox', name: 'SourcinBox', category: 'agents', oauth: false,
    desc: 'AliExpress and 1688 buying agent with QC photos, repacking and consolidated shipping.',
    regions: 'China · 60+ countries', color: '#DB2777', initial: 'SB',
    loginUrl: 'https://www.sourcinbox.com/',
  },
  {
    id: 'zendrop', name: 'Zendrop', category: 'agents', oauth: false,
    desc: 'US-first catalogue with custom packaging, fast dispatch and one-click order routing.',
    regions: 'US · China fulfilment', color: '#4F46E5', initial: 'ZD',
    loginUrl: 'https://app.zendrop.com/',
  },
  {
    id: 'yakkyofy', name: 'Yakkyofy', category: 'agents', oauth: false,
    desc: 'Italian-run sourcing and fulfilment agent with AliExpress migration and branded inserts.',
    regions: 'China · EU fulfilment', color: '#DC2626', initial: 'YK',
    loginUrl: 'https://app.yakkyofy.com/',
  },

  /* -------------------------------------------------- Migration & sync */
  {
    id: 'dsers', name: 'DSers', category: 'migration', oauth: false, feed: 'dsers',
    desc: 'Import existing DSers supplier mappings, bulk orders and AliExpress links in one click.',
    regions: 'Global · supplier mappings', color: '#2563EB', initial: 'DS',
    loginUrl: 'https://www.dsers.com/',
  },
  {
    id: 'autods', name: 'AutoDS', category: 'migration', oauth: false,
    desc: 'Migrate AutoDS listings, pricing rules and stock monitors without losing history.',
    regions: 'Global · marketplace listings', color: '#059669', initial: 'AD',
    loginUrl: 'https://app.autods.com/',
  },
]

export const marketplaceApp = (id: string) => MARKETPLACE_APPS.find(app => app.id === id)

/** Human label for an app's marketplace category. */
export const categoryLabelOf = (app: MarketplaceApp): string =>
  app.category === 'china-direct'
    ? 'China Direct & Wholesale'
    : app.category === 'agents'
      ? 'Dropshipping Agent'
      : 'Store Migration'

export const APP_CATEGORY_COUNT = MARKETPLACE_APPS.length

/** The sourcing adapter that answers this app's keyword searches, if any. */
export const feedForApp = (id: string): SupplierFeed | undefined => marketplaceApp(id)?.feed
