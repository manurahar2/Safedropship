/**
 * Subscription state.
 *
 * The plan the customer picks at checkout is written to its own Firestore
 * document, `users/{uid}/subscription/current`, with a browser mirror so a
 * refresh or an offline moment never sends a paying customer back to the paywall.
 * Payment itself runs through Stripe, PayPal or Razorpay via `/api/checkout`;
 * when a deployment has no processor keys the plan is activated in sandbox mode
 * and labelled as such instead of pretending money moved.
 */

import { getValidSession } from './authService'
import { apiFetch, readApiError } from './apiClient'
import { USERS_COLLECTION, fetchUserField, patchUserProfile } from './firebase'
import { getFirestoreClient } from './firestore'
import { savePlan, type PlanId } from './planService'

export type SubscriptionPlanId = 'trial' | 'starter' | 'pro'
export type SubscriptionStatus = 'trialing' | 'active' | 'canceled'
export type PaymentProvider = 'stripe' | 'paypal' | 'razorpay' | 'sandbox'

export type Subscription = {
  plan: SubscriptionPlanId
  status: SubscriptionStatus
  provider: PaymentProvider
  startedAt: string
  currentPeriodEnd: string
  email?: string
}

export type SubscriptionPlan = {
  id: SubscriptionPlanId
  name: string
  price: number
  yearly: number
  tagline: string
  badge?: string
  highlights: string[]
  /** Workspace plan this subscription unlocks. */
  workspacePlan: PlanId
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'trial',
    name: 'Free Trial',
    price: 0,
    yearly: 0,
    tagline: 'Full workspace, no card, 14 days',
    badge: 'Start here',
    workspacePlan: 'basic',
    highlights: [
      'Every supplier feed unlocked',
      'Product search, details & 1-click import',
      'Import by URL + Chrome extension',
      '1 connected store · 500 products',
      'Cancel any time — nothing is charged',
    ],
  },
  {
    id: 'starter',
    name: 'Starter',
    price: 29,
    yearly: 23,
    tagline: 'For your first real store',
    workspacePlan: 'basic',
    highlights: [
      '2 connected stores',
      '250 orders a month · 500 products',
      'Order sync, blind shipping & tracking gate',
      'Profit rules and supplier price alerts',
      'Email support',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 79,
    yearly: 63,
    tagline: 'Automation for scaling sellers',
    badge: 'Most popular',
    workspacePlan: 'premium',
    highlights: [
      '5 connected stores',
      '1,500 orders a month · 5,000 products',
      '3PL repack routing + branded packing slips',
      '1h auto-sync · AI pricing rules',
      'Priority support · 3 team seats',
    ],
  },
]

export const PAYMENT_PROVIDERS: { id: Exclude<PaymentProvider, 'sandbox'>; label: string; note: string }[] = [
  { id: 'stripe', label: 'Stripe', note: 'Card, Apple Pay, Google Pay' },
  { id: 'paypal', label: 'PayPal', note: 'PayPal balance or linked card' },
  { id: 'razorpay', label: 'Razorpay', note: 'UPI, cards and netbanking (INR)' },
]

export function subscriptionPlan(id: SubscriptionPlanId) {
  return SUBSCRIPTION_PLANS.find(plan => plan.id === id) ?? SUBSCRIPTION_PLANS[0]
}

const localKey = (uid: string) => `safedropship.subscription.${uid}`

function readLocal(uid: string): Subscription | null {
  try {
    const raw = window.localStorage.getItem(localKey(uid))
    return raw ? normalize(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

function writeLocal(uid: string, subscription: Subscription) {
  try {
    window.localStorage.setItem(localKey(uid), JSON.stringify(subscription))
  } catch {
    /* ignore */
  }
}

function normalize(value: unknown): Subscription | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<Subscription>
  const plan = SUBSCRIPTION_PLANS.find(item => item.id === raw.plan)
  if (!plan) return null
  const status: SubscriptionStatus = raw.status === 'trialing' || raw.status === 'canceled' ? raw.status : 'active'
  const provider: PaymentProvider =
    raw.provider === 'stripe' || raw.provider === 'paypal' || raw.provider === 'razorpay' || raw.provider === 'sandbox'
      ? raw.provider
      : 'sandbox'
  return {
    plan: plan.id,
    status,
    provider,
    startedAt: typeof raw.startedAt === 'string' ? raw.startedAt : new Date().toISOString(),
    currentPeriodEnd: typeof raw.currentPeriodEnd === 'string' ? raw.currentPeriodEnd : '',
    email: typeof raw.email === 'string' ? raw.email : undefined,
  }
}

export function subscriptionActive(subscription: Subscription | null): boolean {
  if (!subscription) return false
  if (subscription.status === 'canceled') return false
  if (!subscription.currentPeriodEnd) return true
  return new Date(subscription.currentPeriodEnd).getTime() > Date.now()
}

const skipKey = (uid: string) => `safedropship.planSkipped.${uid}`

function readSkipLocal(uid: string): boolean {
  try {
    return window.localStorage.getItem(skipKey(uid)) === 'true'
  } catch {
    return false
  }
}

/**
 * True once the customer pressed "Skip for now" on the plan screen. It lives on
 * `users/{uid}` with a browser mirror, so a refresh or restart never sends them
 * back to checkout.
 */
export async function loadPlanSkipped(): Promise<boolean> {
  const session = await getValidSession()
  if (!session) return false
  const uid = session.user.id
  if (readSkipLocal(uid)) return true
  const stored = await fetchUserField<unknown>(uid, 'planSkipped')
  if (stored === true) {
    try {
      window.localStorage.setItem(skipKey(uid), 'true')
    } catch {
      /* ignore */
    }
    return true
  }
  return false
}

/**
 * Skip for now — records the default free workspace state on the profile and in
 * this browser before the caller navigates, so the route guard never redirects back.
 */
export async function skipPlanSelection(): Promise<void> {
  const session = await getValidSession()
  if (!session) throw new Error('Log in before opening the workspace.')
  const uid = session.user.id
  try {
    window.localStorage.setItem(skipKey(uid), 'true')
  } catch {
    /* private mode: the Firestore flag still unlocks the workspace */
  }
  const saved = await patchUserProfile(uid, { planSkipped: true })
  if (!saved && !readSkipLocal(uid)) {
    throw new Error('Could not record your choice. Try again in a moment.')
  }
}

async function subscriptionRef(uid: string) {
  const { fs, db } = await getFirestoreClient()
  return fs.doc(db, USERS_COLLECTION, uid, 'subscription', 'current')
}

export async function loadSubscription(): Promise<Subscription | null> {
  const session = await getValidSession()
  if (!session) return null
  const uid = session.user.id
  try {
    const { fs } = await getFirestoreClient()
    const snapshot = await fs.getDoc(await subscriptionRef(uid))
    if (snapshot.exists()) {
      const parsed = normalize(snapshot.data())
      if (parsed) {
        writeLocal(uid, parsed)
        return parsed
      }
    }
  } catch {
    /* fall back to the browser mirror */
  }
  return readLocal(uid)
}

const periodEnd = (plan: SubscriptionPlanId) => {
  const days = plan === 'trial' ? 14 : 30
  return new Date(Date.now() + days * 86_400_000).toISOString()
}

/** Saves the chosen plan (Firestore + browser mirror) and unlocks the matching workspace plan. */
export async function activateSubscription(input: {
  plan: SubscriptionPlanId
  provider: PaymentProvider
  email?: string
  grant?: string
  sessionId?: string
}): Promise<Subscription> {
  const session = await getValidSession()
  if (!session) throw new Error('Log in before choosing a plan.')
  const plan = subscriptionPlan(input.plan)
  const subscription: Subscription = {
    plan: plan.id,
    status: plan.id === 'trial' ? 'trialing' : 'active',
    provider: input.provider,
    startedAt: new Date().toISOString(),
    currentPeriodEnd: periodEnd(plan.id),
    email: input.email ?? session.user.email,
  }

  // The server owns the subscription document; a browser cannot grant itself a
  // paid plan, and Firestore rules reject any client write to it. Only mirror the
  // plan locally once the server has accepted it.
  const response = await apiFetch('/api/subscription/activate', {
    method: 'POST',
    body: JSON.stringify({ plan: plan.id, provider: input.provider, grant: input.grant, sessionId: input.sessionId }),
  })
  if (!response.ok) {
    const failure = await readApiError(response)
    throw new Error(failure.message)
  }
  writeLocal(session.user.id, subscription)
  await savePlan(plan.workspacePlan).catch(() => 'local')
  return subscription
}

export type CheckoutResult =
  | { ok: true; mode: 'live'; url: string }
  | { ok: true; mode: 'sandbox'; grant: string }
  | { ok: false; error: string }

/** Asks the server for a hosted checkout session. `sandbox` means no processor keys yet. */
export async function startCheckout(
  plan: SubscriptionPlanId,
  provider: Exclude<PaymentProvider, 'sandbox'>,
): Promise<CheckoutResult> {
  try {
    const response = await apiFetch('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({ plan, provider }),
    })
    const payload = (await response.json().catch(() => null)) as
      | { ok?: boolean; url?: string; sandbox?: boolean; error?: string }
      | null
    if (!response.ok || !payload?.ok) {
      return { ok: false, error: payload?.error || `Checkout answered ${response.status}.` }
    }
    if (payload.url) return { ok: true, mode: 'live', url: payload.url }
    return { ok: true, mode: 'sandbox', grant: String((payload as { grant?: string }).grant ?? '') }
  } catch {
    return { ok: false, error: 'Checkout is unreachable right now. Start the free trial and add a payment method later.' }
  }
}
