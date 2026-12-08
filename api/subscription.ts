/**
 * POST /api/subscription/activate — { plan: 'trial' | 'starter' | 'pro', provider, grant? }
 *
 * Customers cannot write their own subscription document (Firestore rules deny
 * it), so activation happens here:
 *  - the free trial is self-service;
 *  - a paid plan needs either a signed `grant` issued by /api/checkout when the
 *    deployment has no processor keys, or a Stripe checkout session id that this
 *    route verifies as paid before unlocking anything.
 */

import { createHmac } from 'node:crypto'
import { send, readBody, type ApiRequest, type ApiResponse } from './_http.js'
import { requireUser } from './_auth.js'
import { setDocument } from './_firestore.js'

type Plan = 'trial' | 'starter' | 'pro'

const PLANS: Record<Plan, { label: string; days: number; workspacePlan: string; price: number }> = {
  trial: { label: 'Free Trial', days: 14, workspacePlan: 'basic', price: 0 },
  starter: { label: 'Starter', days: 30, workspacePlan: 'basic', price: 29 },
  pro: { label: 'Pro', days: 30, workspacePlan: 'premium', price: 79 },
}

const secret = () =>
  process.env.CHECKOUT_GRANT_SECRET?.trim()
  || process.env.AMAZON_STATE_SECRET?.trim()
  || process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.slice(-32)
  || 'safedropship-grant'

export function signGrant(uid: string, plan: Exclude<Plan, 'trial'>, hours = 2): string {
  const expires = Date.now() + hours * 3600_000
  const body = Buffer.from(JSON.stringify({ uid, plan, expires })).toString('base64url')
  const mac = createHmac('sha256', secret()).update(body).digest('base64url')
  return `${body}.${mac}`
}

function verifyGrant(grant: string, uid: string, plan: Plan): boolean {
  const [body, mac] = grant.split('.')
  if (!body || !mac) return false
  const expected = createHmac('sha256', secret()).update(body).digest('base64url')
  if (expected !== mac) return false
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      uid?: string
      plan?: string
      expires?: number
    }
    return payload.uid === uid && payload.plan === plan && Number(payload.expires) > Date.now()
  } catch {
    return false
  }
}

async function stripeSessionPaid(sessionId: string): Promise<boolean> {
  const key = process.env.STRIPE_SECRET_KEY?.trim()
  if (!key || !sessionId) return false
  try {
    const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: `Bearer ${key}` },
    })
    if (!response.ok) return false
    const payload = (await response.json()) as { payment_status?: string; status?: string }
    return payload.payment_status === 'paid' || payload.status === 'complete'
  } catch {
    return false
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    send(res, 405, { ok: false, error: 'Use POST.' })
    return
  }
  const user = await requireUser(req, res)
  if (!user) return

  const body = readBody<{ plan?: string; provider?: string; grant?: string; sessionId?: string }>(req) ?? {}
  const plan = String(body.plan ?? '') as Plan
  if (!PLANS[plan]) {
    send(res, 400, { ok: false, error: 'Choose the Free Trial, Starter or Pro plan.' })
    return
  }

  const provider = ['stripe', 'paypal', 'razorpay', 'sandbox'].includes(String(body.provider))
    ? String(body.provider)
    : 'sandbox'

  let allowed = plan === 'trial'
  if (!allowed && body.grant) allowed = verifyGrant(String(body.grant), user.uid, plan)
  if (!allowed && body.sessionId) allowed = await stripeSessionPaid(String(body.sessionId))
  if (!allowed) {
    send(res, 402, {
      ok: false,
      error: 'That plan needs a completed checkout. Start the free trial, or finish the payment and try again.',
    })
    return
  }

  const now = new Date()
  const end = new Date(now.getTime() + PLANS[plan].days * 86_400_000)
  const saved = await setDocument(`users/${user.uid}/subscription/current`, {
    plan,
    status: plan === 'trial' ? 'trialing' : 'active',
    provider,
    startedAt: now.toISOString(),
    currentPeriodEnd: end.toISOString(),
    email: user.email,
    workspacePlan: PLANS[plan].workspacePlan,
  })
  if (!saved) {
    // A deployment without FIREBASE_SERVICE_ACCOUNT_JSON cannot write Firestore.
    // Say that to the customer in words they can act on — never expose config names.
    send(res, 503, {
      ok: false,
      error: 'We could not activate your plan right now. Nothing was charged — try again in a minute, or email support@safedropship.com and we will set it up for you.',
    })
    return
  }

  await setDocument(`users/${user.uid}`, {
    plan: PLANS[plan].workspacePlan,
    paymentStatus: plan === 'trial' ? 'trialing' : 'paid',
    planName: PLANS[plan].label,
    updatedAt: now.toISOString(),
  })

  send(res, 200, {
    ok: true,
    subscription: {
      plan,
      status: plan === 'trial' ? 'trialing' : 'active',
      provider,
      startedAt: now.toISOString(),
      currentPeriodEnd: end.toISOString(),
    },
  })
}
