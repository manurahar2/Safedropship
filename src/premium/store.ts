import { useSyncExternalStore } from 'react'

/**
 * Small durable stores for the premium shell: installed apps, favourites, cart,
 * imported listings and saved preferences. State is cached in memory so
 * `useSyncExternalStore` gets a stable snapshot and every component updates at
 * once, while localStorage keeps it across refreshes.
 */

const cache = new Map<string, unknown>()
const listeners = new Map<string, Set<() => void>>()

function readRaw<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function getStored<T>(key: string, fallback: T): T {
  if (!cache.has(key)) cache.set(key, readRaw(key, fallback))
  const value = cache.get(key)
  /* A key first read with a `null` fallback must not poison every later read:
     the workspace mirror reads a key that was never written, and without this
     `useStored(PRICING_KEY, DEFAULT_PRICING)` would then hand every caller null
     and the home page crashed on `rule.mode`. */
  if (value === null || value === undefined) {
    cache.set(key, fallback)
    return fallback
  }
  /* Corrupt/legacy shape guard: an array-expected key holding an object, or a
     plain-object key holding an array/scalar from before a shape change, must
     not hand the wrong shape to .map/.length/.filter code, which is what left
     every workspace section on the "Try again" boundary. The fallback stands. */
  if (Array.isArray(fallback) !== Array.isArray(value)) {
    cache.set(key, fallback)
    return fallback
  }
  if (typeof fallback === 'object' && fallback !== null && !Array.isArray(fallback)
    && (typeof value !== 'object' || Array.isArray(value))) {
    cache.set(key, fallback)
    return fallback
  }
  return value as T
}

export function setStored<T>(key: string, value: T) {
  cache.set(key, value)
  try { window.localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage disabled */ }
  listeners.get(key)?.forEach(listener => listener())
}

export function subscribeKey(key: string, listener: () => void) {
  if (!listeners.has(key)) listeners.set(key, new Set())
  listeners.get(key)!.add(listener)
  return () => { listeners.get(key)?.delete(listener) }
}

/** Read + write a persisted value that re-renders every consumer on change. */
export function useStored<T>(key: string, fallback: T) {
  const value = useSyncExternalStore(
    listener => subscribeKey(key, listener),
    () => getStored(key, fallback),
    () => getStored(key, fallback),
  )
  const update = (next: T | ((previous: T) => T)) => {
    const resolved = typeof next === 'function' ? (next as (previous: T) => T)(getStored(key, fallback)) : next
    setStored(key, resolved)
  }
  return [value, update] as const
}

export const KEYS = {
  apps: 'safedropship.premium.apps',
  stores: 'safedropship.premium.stores',
  favourites: 'safedropship.premium.favourites',
  cart: 'safedropship.premium.cart',
  imported: 'safedropship.premium.imported',
  addresses: 'safedropship.premium.addresses',
  settings: 'safedropship.premium.settings',
  notifications: 'safedropship.premium.notifications',
  security: 'safedropship.premium.security',
  shippingRules: 'safedropship.premium.shippingRules',
  tickets: 'safedropship.premium.tickets',
  activity: 'safedropship.premium.activity',
  following: 'safedropship.premium.following',
  profile: 'safedropship.premium.profile',
  currency: 'safedropship.currency',
  language: 'safedropship.language',
  addressesInvoice: 'safedropship.premium.invoiceAddresses',
  cards: 'safedropship.premium.cards',
} as const

export type CartLine = { id: string; qty: number }

/** A completed push: which store it went to, the platform behind it and when. */
export type ProductPush = { store: string; platformId: string; pushedAt: string }

export type ImportedProduct = {
  id: string
  title: string
  image: string
  cost: number
  retail: number
  supplier: string
  sku: string
  /** Supplier shipping cost for this listing; empty means the lane estimate. */
  shippingCost?: number
  /** Shipping lane label kept from the supplier listing. */
  shipMethod?: string
  /** Supplier variations (size, colour) kept from the listing. */
  variants?: string[]
  /** The exact supplier page this product was imported from. */
  url?: string
  /** Store listing copy; a push needs at least 20 characters. */
  description?: string
  /** Store chosen for the push; empty until the seller or the picker picks one. */
  store?: string
  /** Set by a successful push — the Import List chip and Store Products read this. */
  push?: ProductPush
  /**
   * The Amazon fields the Auto-fill button filled. They are sent with the next
   * push, so the product does not need to be filled twice.
   */
  amazonListing?: {
    productType: string
    attributes: Record<string, unknown[]>
    missing: string[]
    ai: boolean
    filledAt: string
  }
  importedAt: string
}

/** Store copy for products staged before the description field existed. */
export function defaultDescription(item: Pick<ImportedProduct, 'title' | 'supplier'>): string {
  const title = item.title.trim() || 'Imported product'
  return `${title} — sourced from ${item.supplier || 'a verified supplier'} with blind-safe packaging and tracked delivery.`
}

export const appInstallKey = (id: string) => `app:${id}`
