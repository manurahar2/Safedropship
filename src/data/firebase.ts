/**
 * Firebase bootstrap.
 *
 * One app instance is shared by every module: `auth` for sessions and `db` for
 * Firestore. The config below is the public web config (safe to ship — access is
 * controlled by Firestore security rules, never by hiding these values).
 */

import { initializeApp } from 'firebase/app'
import { browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth'
import { collection, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore'

export const firebaseConfig = {
  apiKey: 'AIzaSyBbdPawzHYkTkL6WnBxkU1xh7ShORKkZgA',
  authDomain: 'safedropship.firebaseapp.com',
  projectId: 'safedropship',
  storageBucket: 'safedropship.firebasestorage.app',
  messagingSenderId: '790990314572',
  appId: '1:790990314572:web:5a56e772f370b50278a8e9',
  measurementId: 'G-NSJQNY9XSS',
}

export const firebaseApp = initializeApp(firebaseConfig)
export const auth = getAuth(firebaseApp)
export const db = getFirestore(firebaseApp)

/**
 * Keep the session in localStorage so closing the tab, refreshing, or reopening
 * the browser signs the user straight back in instead of showing the login modal.
 * Identity Toolkit restores the session before `auth.authStateReady()` resolves.
 */
void setPersistence(auth, browserLocalPersistence).catch(() => {
  /* private-mode browsers can refuse persistent storage; the session still works for the tab */
})

export const USERS_COLLECTION = 'users'
export const REVIEWS_COLLECTION = 'reviews'
export const DISPUTES_COLLECTION = 'dispute_tickets'
export const PRODUCTS_SUBCOLLECTION = 'products'
export const ORDERS_SUBCOLLECTION = 'orders'
export const CONNECTIONS_SUBCOLLECTION = 'connections'

/**
 * Everything the workspace keeps per account lives on one profile document,
 * `users/{uid}`. Plans, settings, routing and connections are fields on it so a
 * single read hydrates the whole app.
 */
export type UserProfile = {
  email?: string
  displayName?: string
  company?: string
  role?: string
  plan?: string
  /** Set when the customer pressed "Skip for now" on the plan screen. */
  planSkipped?: boolean
  /** Admin console columns (written on signup/login, never by the user's own UI). */
  authProvider?: string
  phoneNumber?: string
  signupDate?: string
  lastLoginAt?: string
  paymentStatus?: string
  isBlocked?: boolean
  blockedAt?: string
  accountSettings?: Record<string, unknown>
  repackRouting?: Record<string, unknown>
  connectedApps?: unknown[]
  dashboardMetrics?: Record<string, unknown>
  createdAt?: string
  updatedAt?: string
}

export function userRef(uid: string) {
  return doc(db, USERS_COLLECTION, uid)
}

/** Reads the whole profile document; null when it does not exist or is unreadable. */
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snapshot = await getDoc(userRef(uid))
    return snapshot.exists() ? (snapshot.data() as UserProfile) : null
  } catch {
    return null
  }
}

/** Reads a single field of the profile without caring about the rest. */
export async function fetchUserField<T>(uid: string, field: keyof UserProfile): Promise<T | null> {
  const profile = await fetchUserProfile(uid)
  const value = profile?.[field]
  return value === undefined || value === null ? null : (value as T)
}

/** Merges fields into `users/{uid}` — the write path for all saved user data. */
export async function patchUserProfile(uid: string, patch: Partial<UserProfile>): Promise<boolean> {
  try {
    await setDoc(
      userRef(uid),
      { ...patch, updatedAt: new Date().toISOString() },
      { merge: true },
    )
    return true
  } catch {
    return false
  }
}

/** Creates the profile document on first sign-up or first social sign-in. */
export async function ensureUserProfile(uid: string, seed: Partial<UserProfile>): Promise<boolean> {
  try {
    await setDoc(
      userRef(uid),
      {
        role: 'seller',
        plan: 'free',
        createdAt: new Date().toISOString(),
        ...seed,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    )
    return true
  } catch {
    return false
  }
}

/** Subcollection holding one document per product the seller created. */
export function productsRef(uid: string) {
  return collection(db, USERS_COLLECTION, uid, PRODUCTS_SUBCOLLECTION)
}

/** Subcollection holding one document per order in the workspace. */
export function ordersRef(uid: string) {
  return collection(db, USERS_COLLECTION, uid, ORDERS_SUBCOLLECTION)
}

/** One document per connected store, app or supplier: `users/{uid}/connections/{appId}`. */
export function connectionsRef(uid: string) {
  return collection(db, USERS_COLLECTION, uid, CONNECTIONS_SUBCOLLECTION)
}

export function reviewRef() {
  return collection(db, REVIEWS_COLLECTION)
}

export function reviewsRef() {
  return collection(db, REVIEWS_COLLECTION)
}

export function disputesRef() {
  return collection(db, DISPUTES_COLLECTION)
}
