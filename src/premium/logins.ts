/**
 * Official platform entry points.
 *
 * The App Store two-step install opens the platform's own login page and the
 * app workspace links to the same page, so one map serves both. Safe Dropship
 * never collects a platform password.
 *
 * Every premium app id has an entry here; callers reach this map only after
 * `appById` has confirmed the app exists.
 */

const APP_URLS: Record<string, string> = {
  shopify: 'https://accounts.shopify.com/store-login',
  wed2c: 'https://www.wed2c.com',
  woocommerce: 'https://woocommerce.com/my-account/',
  allvalue: 'https://www.allvalue.com',
  shoplazza: 'https://www.shoplazza.com',
  nuvemshop: 'https://www.nuvemshop.com.br',
  wix: 'https://www.wix.com',
  whop: 'https://whop.com',
  amazon: 'https://sellercentral.amazon.com',
  'tiktok-nonus': 'https://seller.tiktokglobalshop.com',
  'tiktok-us-cross': 'https://seller-us.tiktok.com',
  'tiktok-us-local': 'https://seller-us.tiktok.com',
  'temu-semi': 'https://seller.temu.com',
  'temu-local': 'https://seller.temu.com',
  'temu-warehouse': 'https://seller.temu.com',
  ebay: 'https://signin.ebay.com',
  aliexpress: 'https://login.aliexpress.com',
  mercado: 'https://www.mercadolibre.com',
  lazada: 'https://sellercenter.lazada.com',
  shopee: 'https://seller.shopee.com',
  etsy: 'https://www.etsy.com/sign-in',
  shein: 'https://seller.shein.com',
  miaoshou: 'https://www.miaoshou.com',
  shipstation: 'https://ship.shipstation.com',
  mabang: 'https://www.mabangerp.com',
  chatgpt: 'https://chatgpt.com',
  codex: 'https://openai.com/codex',
  claude: 'https://claude.ai',
  api: 'https://safedropship.com/api-docs',
  others: 'https://safedropship.com/help',
}

/** Login / workspace entry point for a premium app. */
export function appUrlFor(appId: string): string {
  return APP_URLS[appId]
}

const SUPPLIER_LOGIN_URLS: Record<string, string> = {
  AliExpress: 'https://login.aliexpress.com',
  Alibaba: 'https://passport.alibaba.com',
  '1688': 'https://login.1688.com',
  'CJ Dropshipping': 'https://cjdropshipping.com/login.html',
  DSers: 'https://www.dsers.com/',
  'China Direct Factories': 'https://login.1688.com',
}

/** Login page for a catalogue supplier feed (AliExpress, 1688, CJ, DSers...). */
export function supplierLoginUrl(supplier: string): string {
  return SUPPLIER_LOGIN_URLS[supplier]
}
