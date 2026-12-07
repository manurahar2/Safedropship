import type { DisputeTicket } from '../components/DisputeCenter'
import { disputesRef } from './firebase'
import { getFirestoreClient } from './firestore'

/** Dispute tickets live in the top-level `dispute_tickets` collection. */

export function isCloudConfigured() {
  return true
}

/** Firestore rejects undefined values, so strip them before writing. */
const clean = <T,>(value: T): Record<string, unknown> => JSON.parse(JSON.stringify(value ?? {})) as Record<string, unknown>

export async function fetchDisputeTickets(): Promise<DisputeTicket[] | null> {
  try {
    const { fs } = await getFirestoreClient()
    const snapshot = await fs.getDocs(await disputesRef())
    return snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }) as DisputeTicket)
  } catch {
    return null
  }
}

export async function insertDisputeTicket(ticket: DisputeTicket): Promise<boolean> {
  try {
    const { fs, db } = await getFirestoreClient()
    const reference = await disputesRef()
    const payload = clean(ticket)
    const id = typeof payload.id === 'string' && payload.id ? payload.id : fs.doc(reference).id
    await fs.setDoc(fs.doc(db, reference.path, id), { ...payload, id }, { merge: true })
    return true
  } catch {
    return false
  }
}
