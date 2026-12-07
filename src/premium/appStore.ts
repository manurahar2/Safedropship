import { useCallback } from 'react'
import { USERS_COLLECTION } from '../data/firebase'
import { getFirestoreClient } from '../data/firestore'
import { getValidSession } from '../data/authService'
import { getStored, useStored, KEYS } from './store'

/** The App Store catalogue, grouped exactly as the store modal renders it. */
export type AppGroup =
  | 'Smart Website Builder'
  | 'Cross-Border E-commerce Platform'
  | 'ERP Platform'
  | 'AI'
  | 'Others'

export type PremiumApp = {
  id: string
  name: string
  group: AppGroup
  color: string
  initial: string
  desc: string
}

export const APP_GROUPS: AppGroup[] = [
  'Smart Website Builder',
  'Cross-Border E-commerce Platform',
  'ERP Platform',
  'AI',
  'Others',
]

const make = (id: string, name: string, group: AppGroup, color: string, initial: string, desc: string): PremiumApp => ({
  id, name, group, color, initial, desc,
})

export const PREMIUM_APPS: PremiumApp[] = [
  /* Smart Website Builder */
  make('shopify', 'Shopify', 'Smart Website Builder', '#5A8F3C', 'S', 'Sync products, orders and inventory with your Shopify storefront.'),
  make('wed2c', 'WED2C', 'Smart Website Builder', '#1E6FBF', 'W', 'Launch a wedding and occasion storefront with dropship collections.'),
  make('woocommerce', 'WooCommerce', 'Smart Website Builder', '#7F54B3', 'W', 'Connect WordPress WooCommerce for catalogue and order sync.'),
  make('allvalue', 'AllValue', 'Smart Website Builder', '#0D9488', 'A', 'Cross-border storefront builder with built-in China sourcing.'),
  make('shoplazza', 'Shoplazza', 'Smart Website Builder', '#5B21B6', 'S', 'Launch and scale a branded storefront from one dashboard.'),
  make('nuvemshop', 'Nuvemshop', 'Smart Website Builder', '#1E40AF', 'N', 'Latin American storefront platform with local payment rails.'),
  make('wix', 'Wix', 'Smart Website Builder', '#111827', 'W', 'Publish your catalogue to a Wix site with one-click sync.'),
  make('whop', 'Whop', 'Smart Website Builder', '#EC4899', 'W', 'Sell digital and physical bundles to paid communities.'),

  /* Cross-Border E-commerce Platform */
  make('amazon', 'Amazon', 'Cross-Border E-commerce Platform', '#E47911', 'A', 'List products and sync orders with Amazon Seller Central.'),
  make('tiktok-nonus', 'TikTok Shop Non-US', 'Cross-Border E-commerce Platform', '#111827', 'T', 'Connect TikTok Shop outside the United States for order sync.'),
  make('tiktok-us-cross', 'TikTok Shop US Cross Border', 'Cross-Border E-commerce Platform', '#F43F5E', 'T', 'Cross-border fulfilment into TikTok Shop US buyers.'),
  make('tiktok-us-local', 'TikTok Shop US Local', 'Cross-Border E-commerce Platform', '#0EA5E9', 'T', 'US local seller accounts with domestic warehouse routing.'),
  make('temu-semi', 'Temu Semi-Managed', 'Cross-Border E-commerce Platform', '#FB7701', 'T', 'Semi-managed Temu listings with supplier price sync.'),
  make('temu-local', 'Temu Local', 'Cross-Border E-commerce Platform', '#EA580C', 'T', 'Local Temu seller accounts with regional inventory.'),
  make('ebay', 'eBay', 'Cross-Border E-commerce Platform', '#E53238', 'e', 'Publish listings and fulfil eBay orders with tracking sync.'),
  make('aliexpress', 'AliExpress', 'Cross-Border E-commerce Platform', '#E62E04', 'A', 'Import AliExpress listings with variant and stock mapping.'),
  make('mercado', 'Mercado', 'Cross-Border E-commerce Platform', '#FACC15', 'M', 'Mercado Libre listings across Latin America.'),
  make('lazada', 'Lazada', 'Cross-Border E-commerce Platform', '#1D4ED8', 'L', 'Southeast Asia marketplace listings and fulfilment.'),
  make('shopee', 'Shopee', 'Cross-Border E-commerce Platform', '#EE4D2D', 'S', 'Shopee catalogues across Singapore, Malaysia and Indonesia.'),
  make('etsy', 'Etsy', 'Cross-Border E-commerce Platform', '#F56400', 'E', 'Handmade and personalised listings with order sync.'),
  make('temu-warehouse', 'Temu Cooperative Warehouse', 'Cross-Border E-commerce Platform', '#C2410C', 'T', 'Cooperative warehouse stock for Temu managed fulfilment.'),
  make('shein', 'Shein Semi-Managed', 'Cross-Border E-commerce Platform', '#111827', 'S', 'Semi-managed Shein storefront with supplier compliance.'),

  /* ERP Platform */
  make('miaoshou', 'MiaoshouERP', 'ERP Platform', '#2563EB', 'M', 'ERP order, stock and supplier mapping for multi-store sellers.'),
  make('shipstation', 'Shipstation', 'ERP Platform', '#0EA5E9', 'S', 'Multi-carrier label printing and shipping automation.'),
  make('mabang', 'MabangERP', 'ERP Platform', '#7C3AED', 'M', 'Warehouse and listing ERP used by high-volume China sellers.'),

  /* AI */
  make('chatgpt', 'ChatGPT', 'AI', '#10A37F', 'C', 'Generate product copy, ad angles and supplier emails.'),
  make('codex', 'CodeX', 'AI', '#0F172A', 'C', 'Automate storefront code, feeds and data mappings.'),
  make('claude', 'Claude', 'AI', '#D97757', 'C', 'Long-document product research and policy review.'),

  /* Others */
  make('api', 'API', 'Others', '#334155', 'A', 'Connect SafeDropship data to your own systems with a REST API key.'),
  make('others', 'Others', 'Others', '#64748B', 'O', 'Request a custom integration for your platform.'),
]

export const appById = (id: string) => PREMIUM_APPS.find(app => app.id === id)

/** Marketplace/storefront platforms open the Store Connection Center. */
export function isStorePlatform(app: PremiumApp): boolean {
  return app.group === 'Smart Website Builder' || app.group === 'Cross-Border E-commerce Platform'
}

/**
 * Best-effort Firestore mirror of an install. A rejected rule, an expired
 * session or an offline browser never blocks the install: localStorage is the
 * source of truth for the UI.
 */
async function syncInstall(id: string) {
  const app = appById(id)
  if (!app) return
  try {
    const session = await getValidSession()
    if (!session) return
    const { fs, db } = await getFirestoreClient()
    await fs.setDoc(
      fs.doc(db, USERS_COLLECTION, session.user.id, 'installed_apps', id),
      { appId: id, name: app.name, status: 'installed', installedAt: new Date().toISOString(), autoSync: false },
      { merge: true },
    )
  } catch {
    /* rules, network or signed-out: the local install stands */
  }
}

async function syncUninstall(id: string) {
  try {
    const session = await getValidSession()
    if (!session) return
    const { fs, db } = await getFirestoreClient()
    await fs.deleteDoc(fs.doc(db, USERS_COLLECTION, session.user.id, 'installed_apps', id))
  } catch {
    /* rules, network or signed-out: the local uninstall stands */
  }
}

/** Installed app ids, shared by the modal, the sidebar and the installed tab. */
export function useInstalled() {
  const [ids, setIds] = useStored<string[]>(KEYS.apps, [])
  const installed = ids.filter(id => Boolean(appById(id)))

  const install = useCallback((id: string) => {
    setIds(current => (current.includes(id) ? current : [...current, id]))
    void syncInstall(id)
  }, [setIds])

  const uninstall = useCallback((id: string) => {
    setIds(current => current.filter(item => item !== id))
    void syncUninstall(id)
  }, [setIds])

  const toggle = useCallback((id: string) => {
    if (getStored<string[]>(KEYS.apps, []).includes(id)) uninstall(id)
    else install(id)
  }, [install, uninstall])

  return { installed, count: installed.length, install, uninstall, toggle, isInstalled: (id: string) => ids.includes(id) }
}
