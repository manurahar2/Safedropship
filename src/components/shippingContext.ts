import { createContext, useContext } from 'react'
import type { CountryCode, Quote } from '../data/marketplace'

export type ShippingContextValue = {
  from: CountryCode
  to: CountryCode
  setFrom: (code: CountryCode) => void
  setTo: (code: CountryCode) => void
  swap: () => void
  openCalculator: (courierId?: string) => void
  rateFor: (courierId: string) => Quote
}

export const ShippingContext = createContext<ShippingContextValue | null>(null)

export function useShipping() {
  const value = useContext(ShippingContext)
  if (!value) throw new Error('useShipping must be used inside ShippingProvider')
  return value
}

export const defaultParcel = { grams: 500, l: 20, w: 15, h: 10, declared: 49 }
