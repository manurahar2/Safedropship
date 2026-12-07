import { useEffect, useState } from 'react'
import { getValidSession } from './authService'
import { apiFetch, readApiError } from './apiClient'
import { USERS_COLLECTION } from './firebase'
import { getFirestoreClient } from './firestore'
import { marketplaceApp } from './appMarketplace'

/**
 * Installed supplier apps live at `users/{uid}/installed_apps/{appId}`.
 *
 * The document is a customer-owned record of the install and the supplier
 * authorization — it never contains a token, cookie or API key, because the
 * authorization itself happens on the supplier's own site.
 */

export type InstalledStatus = 'installed' | 'authorized'

export type InstalledApp = {
  appId: string
  name: string
  status: InstalledStatus
  installedAt: string
  authorizedAt?: string
  /** Account label the supplier showed, e.g. a masked email or shop name. */
  account?: string
  /** `oauth` = official consent screen, `guided` = bridge sign-in confirmed. */
  method?: 'oauth' | 'guided'
  autoSync?: boolean
}

export const INSTALLED_APPS_CHANGED_EVENT = 'safedropship:installed-apps-changed'

const installedCollection = async (uid: string) => {
  const { fs, db } = await getFirestoreClient()
  return fs.collection(db, USERS_COLLECTION, uid, 'installed_apps')
}

function announce() {
  try {
    window.dispatchEvent(new Event(INSTALLED_APPS_CHANGED_EVENT))
  } catch {
    /* ignore */
  }
}

function normalize(id: string, data: Record<string, unknown>): InstalledApp | null {
  const def = marketplaceApp(id)
  if (!def) return null
  const status: InstalledStatus = data.status === 'authorized' ? 'authorized' : 'installed'
  return {
    appId: id,
    name: def.name,
    status,
    installedAt: String(data.installedAt ?? new Date().toISOString()),
    authorizedAt: typeof data.authorizedAt === 'string' ? data.authorizedAt : undefined,
    account: typeof data.account === 'string' ? data.account : undefined,
    method: data.method === 'oauth' ? 'oauth' : data.method === 'guided' ? 'guided' : undefined,
    autoSync: data.autoSync === true,
  }
}

/** Every app this account has installed, newest first. */
export async function getInstalledApps(): Promise<InstalledApp[]> {
  const session = await getValidSession()
  if (!session) return []
  try {
    const { fs } = await getFirestoreClient()
    const snapshot = await fs.getDocs(await installedCollection(session.user.id))
    return snapshot.docs
      .map(entry => normalize(entry.id, entry.data()))
      .filter((item): item is InstalledApp => item !== null)
      .sort((a, b) => b.installedAt.localeCompare(a.installedAt))
  } catch {
    return []
  }
}

export async function getInstalledApp(appId: string): Promise<InstalledApp | null> {
  const apps = await getInstalledApps()
  return apps.find(item => item.appId === appId) ?? null
}

/** Step 1 — "Install App". Nothing is charged and nothing is authorized yet. */
export async function installApp(appId: string): Promise<InstalledApp> {
  const def = marketplaceApp(appId)
  if (!def) throw new Error('That app is not in the marketplace.')
  const session = await getValidSession()
  if (!session) throw new Error('Sign in before installing an app.')

  const record: InstalledApp = {
    appId,
    name: def.name,
    status: 'installed',
    installedAt: new Date().toISOString(),
  }
  try {
    const { fs } = await getFirestoreClient()
    await fs.setDoc(
      fs.doc(await installedCollection(session.user.id), appId),
      { appId, name: def.name, status: 'installed', installedAt: record.installedAt, autoSync: false },
      { merge: true },
    )
  } catch {
    throw new Error(`${def.name} could not be installed. Check your connection and try again.`)
  }
  announce()
  return record
}

export async function uninstallApp(appId: string): Promise<void> {
  const session = await getValidSession()
  if (!session) return
  try {
    const { fs } = await getFirestoreClient()
    await fs.deleteDoc(fs.doc(await installedCollection(session.user.id), appId))
  } catch {
    throw new Error('The app could not be uninstalled. Try again.')
  }
  announce()
}

/**
 * Step 3 — record that the supplier authorization finished. Only the status,
 * timestamp and account label are stored; no credential ever reaches Firestore.
 */
export async function markAuthorized(
  appId: string,
  account = 'Supplier account',
  method: 'oauth' | 'guided' = 'guided',
): Promise<void> {
  const session = await getValidSession()
  if (!session) throw new Error('Sign in before authorizing an app.')
  try {
    const { fs } = await getFirestoreClient()
    await fs.setDoc(
      fs.doc(await installedCollection(session.user.id), appId),
      {
        appId,
        name: marketplaceApp(appId)?.name ?? appId,
        status: 'authorized',
        authorizedAt: new Date().toISOString(),
        account,
        method,
      },
      { merge: true },
    )
  } catch {
    throw new Error('The authorization could not be saved. Try again.')
  }
  announce()
}

export async function setAutoSync(appId: string, enabled: boolean): Promise<void> {
  const session = await getValidSession()
  if (!session) return
  try {
    const { fs } = await getFirestoreClient()
    await fs.setDoc(fs.doc(await installedCollection(session.user.id), appId), { autoSync: enabled }, { merge: true })
  } catch {
    throw new Error('The sync setting could not be saved.')
  }
  announce()
}

export type AuthorizationStart =
  | { mode: 'oauth'; url: string }
  | { mode: 'bridge'; loginUrl: string; name: string }

/**
 * Step 2 — ask the server where this supplier's sign-in lives. Suppliers with
 * official OAuth keys on the deployment get their real consent screen; everyone
 * else gets the guided bridge. Neither path asks the customer for a key.
 */
export async function startAuthorization(appId: string): Promise<AuthorizationStart> {
  const def = marketplaceApp(appId)
  if (!def) throw new Error('Unknown supplier app.')
  try {
    const response = await apiFetch(`/api/suppliers/oauth/start?supplier=${encodeURIComponent(appId)}`, { method: 'GET' })
    if (response.ok) {
      const payload = (await response.json()) as { mode?: string; url?: string; loginUrl?: string; name?: string }
      if (payload.mode === 'oauth' && payload.url) return { mode: 'oauth', url: payload.url }
      if (payload.loginUrl) {
        return { mode: 'bridge', loginUrl: payload.loginUrl, name: payload.name ?? def.name }
      }
    } else if (response.status >= 500) {
      const failure = await readApiError(response)
      if (!/not configured|unavailable/i.test(failure.message)) throw new Error(failure.message)
    }
  } catch (error) {
    if (error instanceof Error && !/fetch|network|Failed to fetch/i.test(error.message)) throw error
  }
  return { mode: 'bridge', loginUrl: def.loginUrl, name: def.name }
}

/** Live installed-app list for the sidebar badge and both app pages. */
export function useInstalledApps(): { apps: InstalledApp[]; count: number; loading: boolean } {
  const [state, setState] = useState<{ apps: InstalledApp[]; loading: boolean }>({ apps: [], loading: true })

  useEffect(() => {
    let cancelled = false
    const load = () => {
      getInstalledApps()
        .then(apps => { if (!cancelled) setState({ apps, loading: false }) })
        .catch(() => { if (!cancelled) setState(prev => ({ ...prev, loading: false })) })
    }
    const timer = window.setTimeout(load, 0)
    window.addEventListener(INSTALLED_APPS_CHANGED_EVENT, load)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      window.removeEventListener(INSTALLED_APPS_CHANGED_EVENT, load)
    }
  }, [])

  return { apps: state.apps, count: state.apps.length, loading: state.loading }
}
