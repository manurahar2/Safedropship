import { getValidSession, supabasePublishableKey, supabaseUrl } from './authService'

/**
 * Five subscription tiers. The limits and features here are the single source
 * of truth for the pricing page, Settings → Billing and every feature gate.
 */

export type PlanId = 'free' | 'basic' | 'premium' | 'ultra' | 'enterprise'

export type PlanFeature =
  | 'repackRouting'
  | 'multi3pl'
  | 'brandingSlip'
  | 'autoSync'
  | 'aiPricing'
  | 'autoFulfillment'
  | 'customApi'
  | 'prioritySupport'

export type Plan = {
  id: PlanId
  name: string
  price: number
  yearly: number
  tagline: string
  maxStores: number | null
  maxOrdersPerMonth: number | null
  maxProducts: number | null
  max3plWarehouses: number
  /** Auto-sync interval in minutes; null means auto-sync is locked. */
  autoSyncMinutes: number | null
  seats: number
  features: PlanFeature[]
  highlights: string[]
}

export const PLANS: Plan[] = [
  {
    id: 'free', name: 'Free', price: 0, yearly: 0,
    tagline: 'Start selling with the SafeDropship Shield',
    maxStores: 1, maxOrdersPerMonth: 10, maxProducts: 25, max3plWarehouses: 0, autoSyncMinutes: null, seats: 1,
    features: [],
    highlights: [
      '1 connected store',
      '10 orders per month',
      '25 products',
      'Blind-shipping lock & tracking gatekeeper',
      '3PL Repack Routing & Auto-Sync locked',
    ],
  },
  {
    id: 'basic', name: 'Basic', price: 29, yearly: 23,
    tagline: 'For your first real store',
    maxStores: 2, maxOrdersPerMonth: 250, maxProducts: 500, max3plWarehouses: 1, autoSyncMinutes: 1440, seats: 1,
    features: ['repackRouting', 'autoSync'],
    highlights: [
      '2 connected stores',
      '250 orders per month',
      '500 products',
      '1 3PL warehouse routing',
      '24h auto-sync',
    ],
  },
  {
    id: 'premium', name: 'Premium', price: 59, yearly: 47,
    tagline: 'Scale across channels safely',
    maxStores: 5, maxOrdersPerMonth: 1500, maxProducts: 5000, max3plWarehouses: 3, autoSyncMinutes: 60, seats: 1,
    features: ['repackRouting', 'multi3pl', 'brandingSlip', 'autoSync', 'aiPricing'],
    highlights: [
      '5 connected stores',
      '1,500 orders per month',
      '5,000 products',
      'Multi-3PL blind repack + custom branding slip',
      '1h auto-sync · AI pricing rules',
    ],
  },
  {
    id: 'ultra', name: 'Ultra Premium', price: 119, yearly: 95,
    tagline: 'High-volume automation',
    maxStores: 15, maxOrdersPerMonth: 10000, maxProducts: 25000, max3plWarehouses: 10, autoSyncMinutes: 15, seats: 3,
    features: ['repackRouting', 'multi3pl', 'brandingSlip', 'autoSync', 'aiPricing', 'autoFulfillment'],
    highlights: [
      '15 connected stores',
      '10,000 orders per month',
      '25,000 products',
      '15m auto-sync · auto-order fulfilment',
      '3 team seats',
    ],
  },
  {
    id: 'enterprise', name: 'Enterprise', price: 299, yearly: 239,
    tagline: 'Unlimited scale with priority support',
    maxStores: null, maxOrdersPerMonth: null, maxProducts: null, max3plWarehouses: 999, autoSyncMinutes: 15, seats: 10,
    features: ['repackRouting', 'multi3pl', 'brandingSlip', 'autoSync', 'aiPricing', 'autoFulfillment', 'customApi', 'prioritySupport'],
    highlights: [
      'Unlimited stores, orders & products',
      'Custom API access',
      '10 team seats',
      'Priority support · 99.99% SLA',
      '15m auto-sync & auto-order fulfilment',
    ],
  },
]

export function planById(id: PlanId | string | null | undefined): Plan {
  return PLANS.find(plan => plan.id === id) ?? PLANS[0]
}

export function normalizePlanId(value: unknown): PlanId | null {
  return typeof value === 'string' && PLANS.some(plan => plan.id === value) ? (value as PlanId) : null
}

export function planRank(id: PlanId): number {
  return PLANS.findIndex(plan => plan.id === id)
}

export function planAllows(planId: PlanId, feature: PlanFeature): boolean {
  return planById(planId).features.includes(feature)
}

const FEATURE_LABELS: Record<PlanFeature, string> = {
  repackRouting: '3PL Repack Routing',
  multi3pl: 'Multi-3PL blind repack',
  brandingSlip: 'Custom branding slip',
  autoSync: 'Auto-sync',
  aiPricing: 'AI pricing rules',
  autoFulfillment: 'Auto-order fulfilment',
  customApi: 'Custom API access',
  prioritySupport: 'Priority support',
}

export function featureLabel(feature: PlanFeature): string {
  return FEATURE_LABELS[feature]
}

/** Cheapest plan that unlocks a feature, used by the upgrade prompt. */
export function planForFeature(feature: PlanFeature): Plan {
  return PLANS.find(plan => plan.features.includes(feature)) ?? PLANS[PLANS.length - 1]
}

export function limitLabel(limit: number | null): string {
  return limit === null ? 'Unlimited' : limit.toLocaleString()
}

export function planLimitLine(plan: Plan): string {
  const sync = plan.autoSyncMinutes === null ? 'auto-sync locked' : `sync every ${plan.autoSyncMinutes >= 60 ? `${plan.autoSyncMinutes / 60}h` : `${plan.autoSyncMinutes}m`}`
  return `${limitLabel(plan.maxStores)} stores · ${limitLabel(plan.maxOrdersPerMonth)} orders/mo · ${limitLabel(plan.maxProducts)} products · ${sync}`
}

const METADATA_KEY = 'plan'
const localKey = (userId?: string) => (userId ? `safedropship.plan.${userId}` : 'safedropship.plan.local')

function readLocal(userId?: string): PlanId | null {
  try {
    return normalizePlanId(window.localStorage.getItem(localKey(userId)))
  } catch {
    return null
  }
}

function writeLocal(planId: PlanId, userId?: string) {
  try {
    window.localStorage.setItem(localKey(userId), planId)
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

/** Plan is stored per user in Supabase auth metadata, browser copy as fallback. */
export async function loadPlan(): Promise<{ planId: PlanId; signedIn: boolean; source: 'supabase' | 'local' | 'default' }> {
  const session = await getValidSession()
  if (!session) {
    const local = readLocal()
    return { planId: local ?? 'free', signedIn: false, source: local ? 'local' : 'default' }
  }
  if (supabaseUrl && supabasePublishableKey) {
    try {
      const res = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: authHeaders(session.access_token) })
      if (res.ok) {
        const user = await res.json()
        const stored = normalizePlanId(user?.user_metadata?.[METADATA_KEY])
        if (stored) {
          writeLocal(stored, session.user.id)
          return { planId: stored, signedIn: true, source: 'supabase' }
        }
      }
    } catch {
      /* fall through to local */
    }
  }
  const local = readLocal(session.user.id)
  return { planId: local ?? 'free', signedIn: true, source: local ? 'local' : 'default' }
}

export async function savePlan(planId: PlanId): Promise<'supabase' | 'local'> {
  const session = await getValidSession()
  if (!session) {
    writeLocal(planId)
    return 'local'
  }
  writeLocal(planId, session.user.id)
  if (!supabaseUrl || !supabasePublishableKey) return 'local'
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'PUT',
      headers: authHeaders(session.access_token),
      body: JSON.stringify({ data: { [METADATA_KEY]: planId } }),
    })
    return res.ok ? 'supabase' : 'local'
  } catch {
    return 'local'
  }
}
