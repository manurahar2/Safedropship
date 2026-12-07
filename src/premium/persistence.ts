import { useEffect } from 'react'
import { USERS_COLLECTION } from '../data/firebase'
import { getFirestoreClient } from '../data/firestore'
import { KEYS, getStored, setStored, subscribeKey } from './store'
import { PRICING_KEY } from './pricing'

/**
 * Firestore mirror of the seller's workspace.
 *
 * The import list, favourites, pricing rule and connected stores stay instant in
 * localStorage, and every change is also written to `users/{uid}.workspace`, so a
 * second browser signs in to the same list. Only those four values are stored —
 * never a supplier key, a store token or a password.
 */

type WorkspaceField = { field: 'importList' | 'favorites' | 'pricingRules' | 'stores'; key: string }

const FIELDS: WorkspaceField[] = [
  { field: 'importList', key: KEYS.imported },
  { field: 'favorites', key: KEYS.favourites },
  { field: 'pricingRules', key: PRICING_KEY },
  { field: 'stores', key: KEYS.stores },
]

const profileRef = async (uid: string) => {
  const { fs, db } = await getFirestoreClient()
  return fs.doc(db, USERS_COLLECTION, uid)
}

/** Writes one or more workspace values; a rejected rule or offline browser is ignored. */
async function writeFields(uid: string, fields: WorkspaceField[]) {
  try {
    const workspace: Record<string, unknown> = { savedAt: new Date().toISOString() }
    for (const entry of fields) workspace[entry.field] = getStored<unknown>(entry.key, null)
    const { fs } = await getFirestoreClient()
    await fs.setDoc(await profileRef(uid), { workspace }, { merge: true })
  } catch {
    /* offline, signed out or a rule rejected the write: localStorage still has it */
  }
}

/**
 * Adopts the account's saved workspace when it exists, otherwise uploads what is
 * already in this browser. Returns which side won, for diagnostics.
 */
export async function hydrateWorkspace(uid: string): Promise<'remote' | 'local' | 'offline'> {
  if (!uid) return 'offline'
  try {
    const { fs } = await getFirestoreClient()
    const snapshot = await fs.getDoc(await profileRef(uid))
    const saved = snapshot.exists() ? (snapshot.data().workspace as Record<string, unknown> | undefined) : undefined
    if (!saved || typeof saved !== 'object') {
      await writeFields(uid, FIELDS)
      return 'local'
    }

    const missing: WorkspaceField[] = []
    for (const entry of FIELDS) {
      const value = saved[entry.field]
      if (value === undefined || value === null) { missing.push(entry); continue }
      /* An empty saved list must not wipe work staged in this browser before sign-in. */
      const local = getStored<unknown>(entry.key, null)
      if (Array.isArray(value) && value.length === 0 && Array.isArray(local) && local.length > 0) {
        missing.push(entry)
        continue
      }
      setStored(entry.key, value)
    }
    if (missing.length > 0) await writeFields(uid, missing)
    return 'remote'
  } catch {
    return 'offline'
  }
}

/** Writes the changed value a moment after the seller stops editing. */
function watchWorkspace(uid: string): () => void {
  const timers = new Map<string, number>()
  const stop = FIELDS.map(entry => subscribeKey(entry.key, () => {
    const running = timers.get(entry.key)
    if (running) window.clearTimeout(running)
    timers.set(entry.key, window.setTimeout(() => {
      timers.delete(entry.key)
      void writeFields(uid, [entry])
    }, 900))
  }))
  return () => {
    stop.forEach(unsubscribe => unsubscribe())
    timers.forEach(timer => window.clearTimeout(timer))
    timers.clear()
  }
}

/** Hydrates once per signed-in account, then keeps Firestore in step with edits. */
export function useWorkspaceSync(uid: string | null) {
  useEffect(() => {
    if (!uid) return
    let stop: (() => void) | undefined
    let cancelled = false
    void hydrateWorkspace(uid).then(() => {
      if (cancelled) return
      stop = watchWorkspace(uid)
    })
    return () => {
      cancelled = true
      stop?.()
    }
  }, [uid])
}
