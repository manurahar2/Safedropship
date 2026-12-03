import { useEffect, useMemo, useRef, useState } from 'react'
import { appDefinition, CONNECTIONS_CHANGED_EVENT, connectedStorefronts, getConnectedApps, type AppConnection } from './appsService'
import { getValidSession, supabasePublishableKey, supabaseUrl } from './authService'
import { useStore } from './useStore'
import type { Order } from './apiService'
import type { Product } from './products'

/**
 * Command Center numbers are derived from the signed-in user's own data:
 * marketplace connections saved in Supabase plus the orders that flow through
 * those stores. A brand-new account therefore starts at zero, not at demo numbers.
 */

export type DashboardMetrics = {
  connectedStores: number
  storeNames: string[]
  ordersTracked: number
  activeOrders: number
  verifiedOrders: number
  deliveredOrders: number
  awaitingTracking: number
  trackingRatePct: number
  stageCounts: number[]
  revenue: number
  cost: number
  pricedOrders: number
  marginPct: number | null
  lowStockListings: number
  recentOrders: { id: string; store: string; customer: string; total: number; stage: Order['stage'] }[]
}

export const EMPTY_METRICS: DashboardMetrics = {
  connectedStores: 0,
  storeNames: [],
  ordersTracked: 0,
  activeOrders: 0,
  verifiedOrders: 0,
  deliveredOrders: 0,
  awaitingTracking: 0,
  trackingRatePct: 0,
  stageCounts: [0, 0, 0, 0],
  revenue: 0,
  cost: 0,
  pricedOrders: 0,
  marginPct: null,
  lowStockListings: 0,
  recentOrders: [],
}

const round1 = (value: number) => Math.round(value * 10) / 10

/** Products and order lines use slightly different naming, so match on the leading two words. */
const nameKey = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim().split(/\s+/).slice(0, 2).join(' ')

export function computeDashboardMetrics({
  connections,
  orders,
  products,
}: {
  connections: AppConnection[]
  orders: Order[]
  products: Product[]
}): DashboardMetrics {
  const storeApps = connections.filter(item => item.kind === 'store')
  const storeNames = storeApps.map(item => appDefinition(item.appId)?.name ?? item.name)
  const storefronts = connectedStorefronts(connections)
  const scoped = orders.filter(order => storefronts.includes(order.store))

  const priced = scoped
    .map(order => ({
      order,
      unitCost: products.find(product => nameKey(product.name) === nameKey(order.product))?.cost,
    }))
    .filter((entry): entry is { order: Order; unitCost: number } => typeof entry.unitCost === 'number')

  const pricedRevenue = priced.reduce((sum, entry) => sum + entry.order.total, 0)
  const cost = priced.reduce((sum, entry) => sum + entry.unitCost * entry.order.qty, 0)
  const revenue = scoped.reduce((sum, order) => sum + order.total, 0)

  const verifiedOrders = scoped.filter(order => order.verified).length

  return {
    connectedStores: storeApps.length,
    storeNames,
    ordersTracked: scoped.length,
    activeOrders: scoped.filter(order => order.stage < 3).length,
    verifiedOrders,
    deliveredOrders: scoped.filter(order => order.stage === 3).length,
    awaitingTracking: scoped.filter(order => !order.verified).length,
    trackingRatePct: scoped.length ? round1((verifiedOrders / scoped.length) * 100) : 0,
    stageCounts: [0, 1, 2, 3].map(stage => scoped.filter(order => order.stage === stage).length),
    revenue,
    cost,
    pricedOrders: priced.length,
    marginPct: pricedRevenue > 0 ? round1(((pricedRevenue - cost) / pricedRevenue) * 100) : null,
    lowStockListings: products.filter(product => product.active && product.stock < 5).length,
    recentOrders: scoped.slice(0, 3).map(order => ({
      id: order.id,
      store: order.store,
      customer: order.customer,
      total: order.total,
      stage: order.stage,
    })),
  }
}

const METADATA_KEY = 'dashboard_metrics'
const snapshotFallbackKey = (userId: string) => `safedropship.metrics.${userId}`

export type DashboardSnapshot = { metrics: DashboardMetrics; syncedAt: string }

function normalizeSnapshot(raw: unknown): DashboardSnapshot | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Partial<DashboardSnapshot>
  if (!value.metrics || typeof value.metrics !== 'object') return null
  return {
    metrics: { ...EMPTY_METRICS, ...value.metrics },
    syncedAt: typeof value.syncedAt === 'string' ? value.syncedAt : new Date().toISOString(),
  }
}

function readLocalSnapshot(userId: string): DashboardSnapshot | null {
  try {
    const raw = window.localStorage.getItem(snapshotFallbackKey(userId))
    return raw ? normalizeSnapshot(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export async function loadDashboard(): Promise<{
  signedIn: boolean
  connections: AppConnection[]
  snapshot: DashboardSnapshot | null
}> {
  const session = await getValidSession()
  if (!session) return { signedIn: false, connections: [], snapshot: null }

  const connections = await getConnectedApps()
  if (!supabaseUrl || !supabasePublishableKey) {
    return { signedIn: true, connections, snapshot: readLocalSnapshot(session.user.id) }
  }

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${session.access_token}`,
      },
    })
    const user = res.ok ? await res.json() : null
    const snapshot = normalizeSnapshot(user?.user_metadata?.[METADATA_KEY]) ?? readLocalSnapshot(session.user.id)
    return { signedIn: true, connections, snapshot }
  } catch {
    return { signedIn: true, connections, snapshot: readLocalSnapshot(session.user.id) }
  }
}

/** Persists the user's live counts in Supabase so the next login shows the same numbers. */
export async function saveDashboardSnapshot(metrics: DashboardMetrics): Promise<string | null> {
  const session = await getValidSession()
  if (!session) return null
  const snapshot: DashboardSnapshot = { metrics, syncedAt: new Date().toISOString() }
  try {
    window.localStorage.setItem(snapshotFallbackKey(session.user.id), JSON.stringify(snapshot))
  } catch {
    /* ignore */
  }
  if (!supabaseUrl || !supabasePublishableKey) return null
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'PUT',
      headers: {
        apikey: supabasePublishableKey,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: { [METADATA_KEY]: snapshot } }),
    })
    return res.ok ? snapshot.syncedAt : null
  } catch {
    return null
  }
}

export type DashboardState = {
  metrics: DashboardMetrics
  loading: boolean
  signedIn: boolean
  syncedAt: string | null
}

/** Live metrics for the mounted workspace, re-synced to Supabase after changes settle. */
export function useDashboardMetrics(): DashboardState {
  const { orders, products } = useStore()
  const [connections, setConnections] = useState<AppConnection[]>([])
  const [signedIn, setSignedIn] = useState(false)
  const [loading, setLoading] = useState(true)
  const [syncedAt, setSyncedAt] = useState<string | null>(null)
  const saved = useRef('')

  useEffect(() => {
    let cancelled = false
    const refresh = () => {
      loadDashboard()
        .then(result => {
          if (cancelled) return
          setConnections(result.connections)
          setSignedIn(result.signedIn)
          setSyncedAt(result.snapshot?.syncedAt ?? null)
        })
        .catch(() => { /* fall back to zeroed metrics */ })
        .finally(() => { if (!cancelled) setLoading(false) })
    }
    refresh()
    window.addEventListener(CONNECTIONS_CHANGED_EVENT, refresh)
    return () => {
      cancelled = true
      window.removeEventListener(CONNECTIONS_CHANGED_EVENT, refresh)
    }
  }, [])

  const metrics = useMemo(
    () => computeDashboardMetrics({ connections, orders, products }),
    [connections, orders, products],
  )

  useEffect(() => {
    if (!signedIn || loading) return
    const serialized = JSON.stringify(metrics)
    if (serialized === saved.current) return
    const timer = window.setTimeout(() => {
      saved.current = serialized
      saveDashboardSnapshot(metrics)
        .then(stamp => { if (stamp) setSyncedAt(stamp) })
        .catch(() => { /* the counts still render from the live workspace */ })
    }, 800)
    return () => window.clearTimeout(timer)
  }, [metrics, signedIn, loading])

  return { metrics, loading, signedIn, syncedAt }
}
