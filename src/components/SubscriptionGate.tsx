import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { loadPlanSkipped, loadSubscription, subscriptionActive, type Subscription } from '../data/subscriptionService'

/**
 * Login → pay → ready. The dashboard only renders for an account with an active
 * or trialing subscription; everyone else is sent to the checkout screen, which
 * is the only other step after sign-in.
 */
export default function SubscriptionGate({ children }: { children: React.ReactNode }) {
  const [subscription, setSubscription] = useState<Subscription | null>(null)
  const [skipped, setSkipped] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      loadSubscription().catch(() => null),
      loadPlanSkipped().catch(() => false),
    ])
      .then(([next, skip]) => {
        if (cancelled) return
        setSubscription(next)
        setSkipped(skip)
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center gap-2 bg-navy-900 text-sm text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin" /> Opening your workspace…
      </div>
    )
  }

  if (!subscriptionActive(subscription) && !skipped) return <Navigate to="/subscribe" replace />
  return <>{children}</>
}
