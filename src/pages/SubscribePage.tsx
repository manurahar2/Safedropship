import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, CreditCard, Loader2, Lock, Shield, Sparkles, Zap } from 'lucide-react'
import { getValidSession, type AuthSession } from '../data/authService'
import {
  PAYMENT_PROVIDERS, SUBSCRIPTION_PLANS, activateSubscription, loadSubscription, skipPlanSelection, startCheckout,
  subscriptionActive, subscriptionPlan,
  type PaymentProvider, type Subscription, type SubscriptionPlanId,
} from '../data/subscriptionService'

type ProviderId = Exclude<PaymentProvider, 'sandbox'>

/**
 * Step 2 of the customer journey: pick a plan and pay.
 *
 * Choosing the free trial unlocks the workspace instantly. Paid plans go through
 * Stripe, PayPal or Razorpay on the server; a deployment without processor keys
 * activates the plan in sandbox mode and says so instead of pretending a charge.
 */
export default function SubscribePage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [session, setSession] = useState<AuthSession | null>(null)
  const [current, setCurrent] = useState<Subscription | null>(null)
  const [yearly, setYearly] = useState(false)
  const [provider, setProvider] = useState<ProviderId>('stripe')
  const [busy, setBusy] = useState<SubscriptionPlanId | ''>('')
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [skipping, setSkipping] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const active = await getValidSession()
      if (cancelled) return
      setSession(active)
      if (!active) {
        navigate('/login?next=%2Fsubscribe', { replace: true })
        return
      }
      const existing = await loadSubscription()
      if (cancelled) return
      setCurrent(existing)

      const checkout = params.get('checkout')
      const paidPlan = params.get('plan') as SubscriptionPlanId | null
      const paidProvider = params.get('provider') as ProviderId | null
      const sessionId = params.get('session_id') ?? undefined
      if (checkout === 'success' && paidPlan && SUBSCRIPTION_PLANS.some(plan => plan.id === paidPlan)) {
        try {
          const saved = await activateSubscription({
            plan: paidPlan,
            provider: paidProvider ?? 'stripe',
            email: active.user.email,
            sessionId,
          })
          if (cancelled) return
          setCurrent(saved)
          navigate('/dashboard?welcome=1', { replace: true })
          return
        } catch {
          setError('Your payment went through but we could not save the plan. Reload this page to finish setting up.')
        }
      }
      setLoading(false)
    })()
    return () => { cancelled = true }
  }, [navigate, params])

  const choose = async (planId: SubscriptionPlanId) => {
    setError('')
    setNotice('')
    setBusy(planId)
    const plan = subscriptionPlan(planId)
    try {
      if (planId === 'trial') {
        await activateSubscription({ plan: planId, provider: 'sandbox', email: session?.user.email })
        navigate('/dashboard?welcome=1', { replace: true })
        return
      }
      const checkout = await startCheckout(planId, provider)
      if (!checkout.ok) {
        setError(checkout.error)
        return
      }
      if (checkout.mode === 'live') {
        window.location.assign(checkout.url)
        return
      }
      await activateSubscription({ plan: planId, provider: 'sandbox', email: session?.user.email, grant: checkout.grant })
      setNotice(`${plan.name} activated in sandbox mode — no card was charged. Add processor keys on the deployment to take live payments.`)
      window.setTimeout(() => navigate('/dashboard?welcome=1', { replace: true }), 1400)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start checkout.')
    } finally {
      setBusy('')
    }
  }

  const active = subscriptionActive(current)

  /** Skip for now — persist the free workspace state, then open the dashboard. */
  const skip = async () => {
    setError('')
    setSkipping(true)
    try {
      await skipPlanSelection()
      navigate('/dashboard?welcome=1', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not skip plan selection. Try again.')
      setSkipping(false)
    }
  }

  return (
    <div className="min-h-screen bg-navy-900 text-white">
      <header className="border-b border-glassborder">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <button onClick={() => navigate('/dashboard')} className="flex items-center gap-2" aria-label="SafeDropship dashboard">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg maroon-btn">
              <Shield className="h-4 w-4" />
            </div>
            <span className="text-lg font-bold">SafeDropship</span>
          </button>
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="hidden sm:inline">Signed in as {session?.user.email ?? 'your account'}</span>
            <button
              onClick={() => { if (active) navigate('/dashboard'); else void skip() }}
              disabled={skipping}
              className="rounded-lg border border-glassborder px-3 py-1.5 font-semibold hover:bg-white/5 disabled:opacity-60"
            >
              {skipping ? 'Opening…' : active ? 'Open dashboard' : 'Skip for now'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10">
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-amber-300">
            <Sparkles className="h-3 w-3" /> Step 2 of 2 · Choose your plan
          </div>
          <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">You're signed in. Pick a plan and start sourcing.</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400">
            Every plan includes all five supplier feeds, product search, the URL importer and the Chrome extension.
            No API keys, no setup screens — your workspace is ready the moment you choose.
          </p>
        </div>

        {active && current && (
          <div className="mx-auto mt-6 flex max-w-2xl flex-wrap items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <Check className="h-4 w-4" />
            <span>
              Your <strong>{subscriptionPlan(current.plan).name}</strong> plan is active
              {current.currentPeriodEnd ? ` until ${new Date(current.currentPeriodEnd).toLocaleDateString()}` : ''}.
            </span>
            <button onClick={() => navigate('/dashboard', { replace: true })} className="ml-auto rounded-lg maroon-btn px-3 py-1.5 font-bold text-white">
              Go to dashboard
            </button>
          </div>
        )}

        {(notice || error) && (
          <div className={`mx-auto mt-6 max-w-2xl rounded-xl border px-4 py-3 text-[11px] ${error ? 'border-red-500/40 bg-red-500/10 text-red-300' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'}`}>
            {error || notice}
          </div>
        )}

        <div className="mt-6 flex items-center justify-center gap-3 text-xs">
          <span className={!yearly ? 'font-semibold text-white' : 'text-slate-400'}>Monthly</span>
          <button
            onClick={() => setYearly(!yearly)}
            aria-label="Toggle yearly billing"
            className={`relative h-6 w-12 rounded-full transition ${yearly ? 'bg-emerald-500' : 'bg-slate-600'}`}
          >
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${yearly ? 'left-6' : 'left-0.5'}`} />
          </button>
          <span className={yearly ? 'font-semibold text-white' : 'text-slate-400'}>
            Yearly <span className="text-emerald-400">(save 20%)</span>
          </span>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {SUBSCRIPTION_PLANS.map(plan => {
            const price = plan.id === 'trial' ? 0 : yearly ? plan.yearly : plan.price
            const currentPlan = current?.plan === plan.id && active
            const popular = plan.id === 'pro'
            return (
              <div
                key={plan.id}
                className={`flex flex-col rounded-2xl border-2 p-5 ${popular ? 'border-maroon-600 bg-maroon-700/10' : 'border-glassborder bg-navy-900/50'}`}
              >
                <div className="flex items-center gap-2">
                  <div className="text-lg font-bold">{plan.name}</div>
                  {plan.badge && (
                    <span className="ml-auto rounded-full border border-glassborder px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-300">
                      {plan.badge}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-4xl font-extrabold">${price}</span>
                  <span className="text-sm text-slate-400">{plan.id === 'trial' ? '' : '/mo'}</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {plan.id === 'trial' ? '14 days free · no card required' : yearly ? 'billed yearly' : 'billed monthly'}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">{plan.tagline}</div>
                <ul className="mt-4 flex-1 space-y-2">
                  {plan.highlights.map(point => (
                    <li key={point} className="flex items-start gap-2 text-[11.5px] text-slate-300">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> {point}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={() => { void choose(plan.id) }}
                  disabled={busy !== '' || currentPlan || loading}
                  className={`mt-5 flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold transition disabled:opacity-60 ${currentPlan ? 'border border-emerald-500/40 text-emerald-400' : popular ? 'maroon-btn text-white' : 'border border-glassborder text-white hover:bg-white/5'}`}
                >
                  {busy === plan.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : currentPlan ? <Check className="h-3.5 w-3.5" /> : <Zap className="h-3.5 w-3.5" />}
                  {busy === plan.id ? 'Starting…' : currentPlan ? 'Current plan' : plan.id === 'trial' ? 'Start free trial' : `Choose ${plan.name}`}
                </button>
              </div>
            )
          })}
        </div>

        <div className="mx-auto mt-8 max-w-2xl rounded-2xl border border-glassborder bg-navy-900/50 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CreditCard className="h-4 w-4 text-maroon-500" /> Payment method
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Used for Starter and Pro. The free trial needs no payment method at all.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {PAYMENT_PROVIDERS.map(option => (
              <button
                key={option.id}
                onClick={() => setProvider(option.id)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${provider === option.id ? 'border-maroon-600/60 bg-maroon-700/20' : 'border-glassborder hover:bg-white/5'}`}
              >
                <div className="text-xs font-semibold">{option.label}</div>
                <div className="mt-0.5 text-[10px] text-slate-400">{option.note}</div>
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-500">
            <Lock className="h-3 w-3 text-emerald-400" /> Payment details are handled by the processor — SafeDropship never sees your card.
          </div>
        </div>
      </main>
    </div>
  )
}
