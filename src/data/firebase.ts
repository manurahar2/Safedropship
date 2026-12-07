/**
 * Per-account Firestore helpers.
 *
 * The SDK itself is not imported here — `getFirestoreClient()` pulls it in the
 * first time one of these reads or writes runs, so the login screen, the landing
 * page and `/search` never download Firestore. Every helper is therefore async,
 * including the reference builders.
 */

import {
  CONNECTIONS_SUBCOLLECTION,
  DISPUTES_COLLECTION,
  ORDERS_SUBCOLLECTION,
  PRODUCTS_SUBCOLLECTION,
  REVIEWS_COLLECTION,
  USERS_COLLECTION,
  type UserProfile,
} from './firebaseCore'
import { getFirestoreClient } from './firestore'

export {
  auth,
  firebaseApp,
  firebaseConfig,
  CONNECTIONS_SUBCOLLECTION,
  DISPUTES_COLLECTION,
  ORDERS_SUBCOLLECTION,
  PRODUCTS_SUBCOLLECTION,
  REVIEWS_COLLECTION,
  USERS_COLLECTION,
} from './firebaseCore'
export type { UserProfile } from './firebaseCore'

export async function userRef(uid: string) {
  const { fs, db } = await getFirestoreClient()
  return fs.doc(db, USERS_COLLECTION, uid)
}

/** Reads the whole profile document; null when it does not exist or is unreadable. */
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const { fs } = await getFirestoreClient()
    const snapshot = await fs.getDoc(await userRef(uid))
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
    const { fs } = await getFirestoreClient()
    await fs.setDoc(
      await userRef(uid),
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
    const { fs } = await getFirestoreClient()
    await fs.setDoc(
      await userRef(uid),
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
export async function productsRef(uid: string) {
  const { fs, db } = await getFirestoreClient()
  return fs.collection(db, USERS_COLLECTION, uid, PRODUCTS_SUBCOLLECTION)
}

/** Subcollection holding one document per order in the workspace. */
export async function ordersRef(uid: string) {
  const { fs, db } = await getFirestoreClient()
  return fs.collection(db, USERS_COLLECTION, uid, ORDERS_SUBCOLLECTION)
}

/** One document per connected store, app or supplier: `users/{uid}/connections/{appId}`. */
export async function connectionsRef(uid: string) {
  const { fs, db } = await getFirestoreClient()
  return fs.collection(db, USERS_COLLECTION, uid, CONNECTIONS_SUBCOLLECTION)
}

export async function reviewRef() {
  const { fs, db } = await getFirestoreClient()
  return fs.collection(db, REVIEWS_COLLECTION)
}

export async function reviewsRef() {
  const { fs, db } = await getFirestoreClient()
  return fs.collection(db, REVIEWS_COLLECTION)
}

export async function disputesRef() {
  const { fs, db } = await getFirestoreClient()
  return fs.collection(db, DISPUTES_COLLECTION)
}
