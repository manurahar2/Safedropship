/**
 * Firestore, fetched on demand.
 *
 * The Firestore SDK is ~110 kB gzipped, so it is not part of the initial page
 * load at all: this module is the only place that imports `firebase/firestore`,
 * and it does so dynamically. The first document read or write (a profile
 * hydrate, a saved workspace, a review) downloads the chunk; a guest browsing
 * `/search` never pays for it. One shared promise means concurrent callers
 * trigger a single download and a single default database instance.
 */

import type * as FirestoreSdk from 'firebase/firestore'
import { firebaseApp } from './firebaseCore'

export type FirestoreClient = { fs: typeof FirestoreSdk; db: FirestoreSdk.Firestore }

let client: Promise<FirestoreClient> | null = null

/** The SDK module and the shared database, loaded the first time it is needed. */
export function getFirestoreClient(): Promise<FirestoreClient> {
  client ??= import('firebase/firestore').then(fs => ({ fs, db: fs.getFirestore(firebaseApp) }))
  return client
}
