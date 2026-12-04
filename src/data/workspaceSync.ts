/**
 * Products and orders are stored per account in Firestore:
 *
 *   users/{uid}/products/{productId}
 *   users/{uid}/orders/{orderId}
 *
 * The workspace still reads from its in-memory store for instant UI, and mirrors
 * every change here on a short debounce so a reload (or another device) restores
 * the same catalogue and order pipeline.
 */

import { doc, getDocs, writeBatch } from 'firebase/firestore'
import { auth, db, ordersRef, productsRef } from './firebase'

const SYNC_DEBOUNCE_MS = 1200
const BATCH_LIMIT = 400

/** Firestore document ids cannot contain slashes; order ids like SD-1042 are fine. */
const docId = (id: string) =>
  String(id || Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g, '_')

/** Drops undefined values, which Firestore rejects. */
const clean = (value: unknown): Record<string, unknown> =>
  JSON.parse(JSON.stringify(value ?? {})) as Record<string, unknown>

export type WorkspaceSnapshot<TProduct, TOrder> = { products: TProduct[]; orders: TOrder[] }

export async function loadWorkspaceSnapshot<TProduct, TOrder>(): Promise<WorkspaceSnapshot<TProduct, TOrder> | null> {
  const uid = auth.currentUser?.uid
  if (!uid) return null
  try {
    const [productDocs, orderDocs] = await Promise.all([getDocs(productsRef(uid)), getDocs(ordersRef(uid))])
    return {
      products: productDocs.docs.map(entry => entry.data() as TProduct),
      orders: orderDocs.docs.map(entry => entry.data() as TOrder),
    }
  } catch {
    return null
  }
}

async function writeCollection<T extends { id: string }>(
  uid: string,
  path: 'products' | 'orders',
  items: T[],
) {
  const reference = path === 'products' ? productsRef(uid) : ordersRef(uid)
  const existing = await getDocs(reference)
  const keep = new Set(items.map(item => docId(item.id)))

  let batch = writeBatch(db)
  let pending = 0
  const flush = async () => {
    if (!pending) return
    await batch.commit()
    batch = writeBatch(db)
    pending = 0
  }

  for (const item of items) {
    const { id, ...rest } = item as T & Record<string, unknown>
    batch.set(doc(reference, docId(String(id))), { ...clean(rest), id: String(id) }, { merge: true })
    pending += 1
    if (pending >= BATCH_LIMIT) await flush()
  }

  for (const entry of existing.docs) {
    if (keep.has(entry.id)) continue
    batch.delete(entry.ref)
    pending += 1
    if (pending >= BATCH_LIMIT) await flush()
  }

  await flush()
}

/** Writes the full product + order lists for the signed-in account. */
export async function saveWorkspaceSnapshot<TProduct extends { id: string }, TOrder extends { id: string }>(
  products: TProduct[],
  orders: TOrder[],
): Promise<boolean> {
  const uid = auth.currentUser?.uid
  if (!uid) return false
  try {
    await writeCollection(uid, 'products', products)
    await writeCollection(uid, 'orders', orders)
    return true
  } catch {
    return false
  }
}

let timer: number | null = null

/** Debounced mirror of the workspace into Firestore; a no-op for guests. */
export function scheduleWorkspaceSync<TProduct extends { id: string }, TOrder extends { id: string }>(
  products: TProduct[],
  orders: TOrder[],
) {
  if (typeof window === 'undefined' || !auth.currentUser) return
  if (timer !== null) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    timer = null
    void saveWorkspaceSnapshot(products, orders)
  }, SYNC_DEBOUNCE_MS)
}
