import { createContext, useContext } from 'react'
import type { CollectionId, SupplierId, TrendProduct } from './catalog'
import type { Palette } from './theme'

export const CURRENCIES = [
  { code: 'USD', label: 'US Dollar', symbol: '$', rate: 1 },
  { code: 'GBP', label: 'British Pound', symbol: '£', rate: 0.79 },
  { code: 'EUR', label: 'Euro', symbol: '€', rate: 0.92 },
  { code: 'CAD', label: 'Canadian Dollar', symbol: 'CA$', rate: 1.37 },
  { code: 'AUD', label: 'Australian Dollar', symbol: 'A$', rate: 1.52 },
  { code: 'INR', label: 'Indian Rupee', symbol: '₹', rate: 83.2 },
] as const

export type CurrencyCode = typeof CURRENCIES[number]['code']

export const LANGUAGES = ['English', 'Español', 'Français', 'Deutsch', 'Português', 'العربية'] as const
export type Language = typeof LANGUAGES[number]

export type ThemeEngine = {
  palette: Palette
  index: number
  auto: boolean
  setAuto: (value: boolean) => void
  cycle: () => void
  choose: (next: number) => void
}

export type PremiumUser = {
  name: string
  email: string
  id: string
  role: string
}

export type PremiumContextValue = {
  notify: (message: string) => void
  currency: CurrencyCode
  setCurrency: (code: CurrencyCode) => void
  language: Language
  setLanguage: (language: Language) => void
  fmt: (usd: number) => string
  view: string
  go: (view: string) => void
  collection: CollectionId | 'all'
  setCollection: (collection: CollectionId | 'all') => void
  query: string
  setQuery: (query: string) => void
  search: (term: string) => void
  /** Supplier source chosen in the top bar or on the sourcing page. */
  supplierFilter: SupplierId | 'all'
  setSupplierFilter: (supplier: SupplierId | 'all') => void
  /** Raised while the sourcing page is reading suppliers, so every search button shows its busy state. */
  searchBusy: boolean
  setSearchBusy: (busy: boolean) => void
  searchTick: number
  openProduct: (product: TrendProduct) => void
  openAppStore: (tab?: 'all' | 'installed') => void
  openStoreCenter: (platformId?: string) => void
  openInfo: (title: string, body: string[]) => void
  theme: ThemeEngine
  user: PremiumUser | null
  setUser: (user: PremiumUser | null) => void
  openAuth: (mode: 'login' | 'register') => void
}

export const PremiumContext = createContext<PremiumContextValue | null>(null)

export function usePremium(): PremiumContextValue {
  const context = useContext(PremiumContext)
  if (!context) throw new Error('usePremium must be used inside the premium shell')
  return context
}
