import { doc, getDocs, setDoc } from 'firebase/firestore'
import type { DisputeTicket } from '../components/DisputeCenter'
import { db, disputesRef } from './firebase'

/** Dispute tickets live in the top-level `dispute_tickets` collection. */

export function isCloudConfigured() {
  return true
}

/** Firestore rejects undefined values, so strip them before writing. */
const clean = <T,>(value: T): Record<string, unknown> => JSON.parse(JSON.stringify(value ?? {})) as Record<string, unknown>

export async function fetchDisputeTickets(): Promise<DisputeTicket[] | null> {
  try {
    const snapshot = await getDocs(disputesRef())
    return snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }) as DisputeTicket)
  } catch {
    return null
  }
}

export async function insertDisputeTicket(ticket: DisputeTicket): Promise<boolean> {
  try {
    const payload = clean(ticket)
    const id = typeof payload.id === 'string' && payload.id ? payload.id : doc(disputesRef()).id
    await setDoc(doc(db, disputesRef().path, id), { ...payload, id }, { merge: true })
    return true
  } catch {
    return false
  }
}
