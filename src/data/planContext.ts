import { createContext, useContext } from 'react'
import type { Plan, PlanFeature, PlanId } from './planService'

export type PlanContextValue = {
  plan: Plan
  planId: PlanId
  loading: boolean
  signedIn: boolean
  upgradeOpen: boolean
  upgradeReason: string
  requestUpgrade: (reason?: string, feature?: PlanFeature) => void
  closeUpgrade: () => void
  selectPlan: (planId: PlanId) => Promise<void>
  savingPlan: boolean
  upgradeMessage: string
}

export const PlanContext = createContext<PlanContextValue | null>(null)

export function usePlan(): PlanContextValue {
  const context = useContext(PlanContext)
  if (!context) throw new Error('usePlan must be used inside PlanProvider')
  return context
}
