/**
 * Firebase app + Auth bootstrap.
 *
 * Deliberately contains no Firestore import: this module is on the first-paint
 * path (AuthBoot restores the session before the app renders), so it must stay
 * as small as the session check. `firestore.ts` loads the database SDK the first
 * time a document is actually read or written.
 */

import { initializeApp } from 'firebase/app'
import { browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth'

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

/**
 * Keep the session in localStorage so closing the tab, refreshing, or reopening
 * the browser signs the user straight back in instead of showing the login modal.
 * Identity Toolkit restores the session before `auth.authStateReady()` resolves.
 */
/**
 * Awaited by every sign-in before it opens a window: Firebase rejects a sign-in
 * that starts while the persistence switch is still settling, which is one of the
 * ways a provider popup closes itself right after opening.
 */
export const authPersistenceReady: Promise<void> = setPersistence(auth, browserLocalPersistence).catch(() => {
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
