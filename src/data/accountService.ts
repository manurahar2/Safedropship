import { getValidSession, supabasePublishableKey, supabaseUrl } from './authService'

/**
 * Per-user workspace settings. Everything is stored in the Supabase auth
 * user's metadata (`account_settings`) so it follows the account across
 * devices, with a browser copy as the offline fallback.
 */

export type RoundingMode = '.99' | '.95'

export type AccountSettings = {
  profile: {
    fullName: string
    brandName: string
    phone: string
    twoFactorEnabled: boolean
  }
  pricing: {
    globalMarkupPct: number
    minMarginPct: number
    rounding: RoundingMode
    taxPct: number
    currency: string
  }
  shipping: {
    warehouseId: string
    blindRepack: boolean
    removeInvoice: boolean
    packingSlipBranding: string
    carrier: string
  }
  automation: {
    stripWatermarks: boolean
    prohibitedKeywords: string
    syncMinutes: number
    autoPauseOutOfStock: boolean
    autoFulfill: boolean
  }
  notifications: {
    orderEmails: boolean
    lowStockEmails: boolean
  }
  updatedAt: string | null
}

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD', 'AED']
export const CARRIERS = ['DHL Express', 'FedEx', 'UPS', 'YunExpress', '4PX', 'USPS', 'Royal Mail', 'India Post']
export const SYNC_OPTIONS: { value: number; label: string; minPlan: 'basic' | 'premium' | 'ultra' }[] = [
  { value: 1440, label: 'Every 24 hours', minPlan: 'basic' },
  { value: 360, label: 'Every 6 hours', minPlan: 'basic' },
  { value: 60, label: 'Every hour', minPlan: 'premium' },
  { value: 15, label: 'Every 15 minutes', minPlan: 'ultra' },
]

export const DEFAULT_ACCOUNT_SETTINGS: AccountSettings = {
  profile: { fullName: '', brandName: '', phone: '', twoFactorEnabled: false },
  pricing: { globalMarkupPct: 150, minMarginPct: 25, rounding: '.99', taxPct: 0, currency: 'USD' },
  shipping: { warehouseId: '', blindRepack: true, removeInvoice: true, packingSlipBranding: '', carrier: 'DHL Express' },
  automation: {
    stripWatermarks: true,
    prohibitedKeywords: 'replica, fake, counterfeit, OEM, generic',
    syncMinutes: 1440,
    autoPauseOutOfStock: true,
    autoFulfill: false,
  },
  notifications: { orderEmails: true, lowStockEmails: true },
  updatedAt: null,
}

const METADATA_KEY = 'account_settings'
const localKey = (userId?: string) => (userId ? `safedropship.settings.${userId}` : 'safedropship.settings.local')

const num = (value: unknown, fallback: number) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}
const bool = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback)
const text = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback)

export function sanitizeSettings(value: unknown): AccountSettings {
  const raw = (value ?? {}) as Record<string, unknown>
  const profile = (raw.profile ?? {}) as Record<string, unknown>
  const pricing = (raw.pricing ?? {}) as Record<string, unknown>
  const shipping = (raw.shipping ?? {}) as Record<string, unknown>
  const automation = (raw.automation ?? {}) as Record<string, unknown>
  const notifications = (raw.notifications ?? {}) as Record<string, unknown>
  const rounding = pricing.rounding === '.95' ? '.95' : '.99'
  const syncMinutes = SYNC_OPTIONS.some(option => option.value === num(automation.syncMinutes, 1440))
    ? num(automation.syncMinutes, 1440)
    : 1440
  return {
    profile: {
      fullName: text(profile.fullName),
      brandName: text(profile.brandName),
      phone: text(profile.phone),
      twoFactorEnabled: bool(profile.twoFactorEnabled, false),
    },
    pricing: {
      globalMarkupPct: Math.min(1000, Math.max(0, num(pricing.globalMarkupPct, 150))),
      minMarginPct: Math.min(95, Math.max(0, num(pricing.minMarginPct, 25))),
      rounding,
      taxPct: Math.min(50, Math.max(0, num(pricing.taxPct, 0))),
      currency: CURRENCIES.includes(text(pricing.currency)) ? text(pricing.currency) : 'USD',
    },
    shipping: {
      warehouseId: text(shipping.warehouseId),
      blindRepack: bool(shipping.blindRepack, true),
      removeInvoice: bool(shipping.removeInvoice, true),
      packingSlipBranding: text(shipping.packingSlipBranding),
      carrier: CARRIERS.includes(text(shipping.carrier)) ? text(shipping.carrier) : 'DHL Express',
    },
    automation: {
      stripWatermarks: bool(automation.stripWatermarks, true),
      prohibitedKeywords: text(automation.prohibitedKeywords, DEFAULT_ACCOUNT_SETTINGS.automation.prohibitedKeywords),
      syncMinutes,
      autoPauseOutOfStock: bool(automation.autoPauseOutOfStock, true),
      autoFulfill: bool(automation.autoFulfill, false),
    },
    notifications: {
      orderEmails: bool(notifications.orderEmails, true),
      lowStockEmails: bool(notifications.lowStockEmails, true),
    },
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  }
}

function readLocal(userId?: string): AccountSettings | null {
  try {
    const raw = window.localStorage.getItem(localKey(userId))
    return raw ? sanitizeSettings(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

function writeLocal(settings: AccountSettings, userId?: string) {
  try {
    window.localStorage.setItem(localKey(userId), JSON.stringify(settings))
  } catch {
    /* ignore */
  }
}

function authHeaders(token: string) {
  return {
    apikey: supabasePublishableKey ?? '',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
}

export async function loadAccountSettings(): Promise<{
  settings: AccountSettings
  source: 'supabase' | 'local' | 'default'
}> {
  const session = await getValidSession()
  if (session && supabaseUrl && supabasePublishableKey) {
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: authHeaders(session.access_token) })
      if (res.ok) {
        const user = await res.json()
        const stored = user?.user_metadata?.[METADATA_KEY]
        if (stored) {
          const settings = sanitizeSettings(stored)
          writeLocal(settings, session.user.id)
          return { settings, source: 'supabase' }
        }
        const local = readLocal(session.user.id)
        return { settings: local ?? DEFAULT_ACCOUNT_SETTINGS, source: local ? 'local' : 'default' }
      }
    } catch {
      /* fall through to local */
    }
    const local = readLocal(session.user.id)
    return { settings: local ?? DEFAULT_ACCOUNT_SETTINGS, source: local ? 'local' : 'default' }
  }
  const local = readLocal(session?.user.id)
  return { settings: local ?? DEFAULT_ACCOUNT_SETTINGS, source: local ? 'local' : 'default' }
}

/** Saves settings + the display name/brand to the signed-in user's Supabase metadata. */
export async function saveAccountSettings(settings: AccountSettings): Promise<'supabase' | 'local'> {
  const next: AccountSettings = { ...sanitizeSettings(settings), updatedAt: new Date().toISOString() }
  const session = await getValidSession()
  if (!session) {
    writeLocal(next)
    return 'local'
  }
  writeLocal(next, session.user.id)
  if (!supabaseUrl || !supabasePublishableKey) return 'local'
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'PUT',
      headers: authHeaders(session.access_token),
      body: JSON.stringify({
        data: {
          [METADATA_KEY]: next,
          name: next.profile.fullName || undefined,
          company: next.profile.brandName || undefined,
          phone: next.profile.phone || undefined,
        },
      }),
    })
    return res.ok ? 'supabase' : 'local'
  } catch {
    return 'local'
  }
}
