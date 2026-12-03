import { useEffect, useMemo, useState } from 'react'
import { AUTH_CHANGED_EVENT } from '../data/authService'
import {
  loadPlan,
  planById,
  planForFeature,
  savePlan,
  featureLabel,
  type PlanFeature,
  type PlanId,
} from '../data/planService'
import { PlanContext, type PlanContextValue } from '../data/planContext'
import UpgradeModal from './UpgradeModal'

export default function PlanProvider({ children }: { children: React.ReactNode }) {
  const [planId, setPlanId] = useState<PlanId>('free')
  const [loading, setLoading] = useState(true)
  const [signedIn, setSignedIn] = useState(false)
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [upgradeReason, setUpgradeReason] = useState('')
  const [savingPlan, setSavingPlan] = useState(false)
  const [upgradeMessage, setUpgradeMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      loadPlan()
        .then(result => {
          if (cancelled) return
          setPlanId(result.planId)
          setSignedIn(result.signedIn)
        })
        .catch(() => { /* keep the free plan */ })
        .finally(() => { if (!cancelled) setLoading(false) })
    }
    refresh()
    window.addEventListener(AUTH_CHANGED_EVENT, refresh)
    return () => {
      cancelled = true
      window.removeEventListener(AUTH_CHANGED_EVENT, refresh)
    }
  }, [])

  const plan = useMemo(() => planById(planId), [planId])

  const requestUpgrade = (reason?: string, feature?: PlanFeature) => {
    setUpgradeMessage('')
    setUpgradeReason(
      reason ||
        (feature
          ? `${featureLabel(feature)} is available on the ${planForFeature(feature).name} plan.`
          : 'This feature is not included in your current plan.'),
    )
    setUpgradeOpen(true)
  }

  const selectPlan = async (nextPlanId: PlanId) => {
    setSavingPlan(true)
    setUpgradeMessage('')
    const source = await savePlan(nextPlanId)
    setPlanId(nextPlanId)
    setSavingPlan(false)
    setUpgradeMessage(
      source === 'supabase'
        ? 'Plan updated and saved to your Supabase account.'
        : 'Plan saved in this browser — sign in to sync it to Supabase.',
    )
    window.setTimeout(() => setUpgradeOpen(false), 1200)
  }

  const value: PlanContextValue = {
    plan,
    planId,
    loading,
    signedIn,
    upgradeOpen,
    upgradeReason,
    requestUpgrade,
    closeUpgrade: () => setUpgradeOpen(false),
    selectPlan,
    savingPlan,
    upgradeMessage,
  }

  return (
    <PlanContext.Provider value={value}>
      {children}
      <UpgradeModal
        open={upgradeOpen}
        reason={upgradeReason}
        currentPlanId={planId}
        saving={savingPlan}
        message={upgradeMessage}
        onClose={() => setUpgradeOpen(false)}
        onSelect={next => { void selectPlan(next) }}
      />
    </PlanContext.Provider>
  )
}
