/**
 * Supabase Auth (GoTrue) client.
 *
 * Uses the public project URL + publishable key from VITE_ env vars only.
 * Session tokens live in localStorage; API keys never do.
 */

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const supabasePublishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const authConfigured = Boolean(supabaseUrl && supabasePublishableKey)

export type SupabaseUser = {
  id: string
  email?: string
  user_metadata?: { name?: string; company?: string; role?: string }
  app_metadata?: { role?: string; [key: string]: unknown }
}

export type SupabaseSession = {
  access_token: string
  refresh_token: string
  expires_at: number
  user: SupabaseUser
}

const SESSION_KEY = 'safedropship.auth.session'

/** Fired when the signed-in session changes so plan/settings gating can refresh. */
export const AUTH_CHANGED_EVENT = 'safedropship:auth-changed'

function baseHeaders(token?: string) {
  const headers: Record<string, string> = {
    apikey: supabasePublishableKey ?? '',
    'Content-Type': 'application/json',
  }
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

export function readSession(): SupabaseSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SupabaseSession
    return parsed?.access_token ? parsed : null
  } catch {
    return null
  }
}

function writeSession(session: SupabaseSession | null) {
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else window.localStorage.removeItem(SESSION_KEY)
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
  } catch {
    /* ignore */
  }
}

export type OAuthProvider = 'google' | 'github' | 'apple' | 'azure'

export const OAUTH_PROVIDERS: { id: OAuthProvider; label: string; hint: string }[] = [
  { id: 'google', label: 'Google', hint: 'Gmail & Workspace' },
  { id: 'github', label: 'GitHub', hint: 'Developer account' },
  { id: 'apple', label: 'Apple', hint: 'Sign in with Apple' },
  { id: 'azure', label: 'Microsoft', hint: 'Outlook & Microsoft 365' },
]

function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split('.')[1]
  if (!part) return {}
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  try {
    const bytes = Uint8Array.from(atob(padded), char => char.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
  } catch {
    return {}
  }
}

/** Builds a user object from the JWT Supabase returns in the URL fragment. */
export function userFromAccessToken(token: string): SupabaseUser {
  const payload = decodeJwtPayload(token)
  return {
    id: String(payload.sub ?? ''),
    email: typeof payload.email === 'string' ? payload.email : undefined,
    user_metadata: (payload.user_metadata as SupabaseUser['user_metadata']) ?? {},
    app_metadata: (payload.app_metadata as SupabaseUser['app_metadata']) ?? {},
  }
}

export type AuthRedirectResult = { session: SupabaseSession | null; error: string | null; recovery: boolean }

/**
 * Reads the tokens Supabase appends to the URL after an OAuth or password
 * recovery redirect and stores the session. The fragment is removed so the
 * token never sits in the address bar or browser history.
 */
export function consumeAuthRedirect(): AuthRedirectResult {
  if (typeof window === 'undefined') return { session: null, error: null, recovery: false }
  const raw = window.location.hash.replace(/^#/, '')
  if (!raw) return { session: null, error: null, recovery: false }
  const params = new URLSearchParams(raw)
  const accessToken = params.get('access_token')
  const error = params.get('error_description') || params.get('error')
  const recovery = params.get('type') === 'recovery'
  if (!accessToken && !error) return { session: null, error: null, recovery: false }
  try {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
  } catch {
    /* ignore */
  }
  if (error || !accessToken) {
    return { session: null, error: error ?? 'Sign-in was cancelled. Please try again.', recovery }
  }
  const expiresIn = Number(params.get('expires_in') ?? 3600)
  const session: SupabaseSession = {
    access_token: accessToken,
    refresh_token: params.get('refresh_token') ?? '',
    expires_at: Number(params.get('expires_at')) || Math.floor(Date.now() / 1000) + expiresIn,
    user: userFromAccessToken(accessToken),
  }
  writeSession(session)
  return { session, error: null, recovery }
}

export function callbackUrl(path = '/dashboard'): string {
  return `${window.location.origin}${path}`
}

/** Redirects to the Supabase OAuth consent screen for Google, GitHub, Apple or Microsoft. */
export async function signInWithOAuth(provider: OAuthProvider, nextPath = '/dashboard'): Promise<void> {
  if (!authConfigured) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  const url = `${supabaseUrl}/auth/v1/authorize?provider=${encodeURIComponent(provider)}&redirect_to=${encodeURIComponent(callbackUrl(nextPath))}`
  window.location.assign(url)
}

async function errorMessage(res: Response) {
  try {
    const body = await res.json()
    return body.error_description || body.msg || body.message || body.error || `Request failed (${res.status})`
  } catch {
    return `Request failed (${res.status})`
  }
}

async function request(path: string, init: RequestInit) {
  if (!authConfigured) throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  const res = await fetch(`${supabaseUrl}${path}`, init)
  if (!res.ok) throw new Error(await errorMessage(res))
  return res.json()
}

export type AuthResult =
  | { kind: 'session'; session: SupabaseSession }
  | { kind: 'confirmation'; user: SupabaseUser }

export async function signUpWithPassword(input: {
  email: string
  password: string
  name: string
  company?: string
  role: string
}): Promise<AuthResult> {
  const data = await request('/auth/v1/signup', {
    method: 'POST',
    headers: baseHeaders(),
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      data: { name: input.name, company: input.company, role: input.role },
    }),
  })

  if (data?.access_token) {
    const session: SupabaseSession = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
      user: data.user,
    }
    writeSession(session)
    return { kind: 'session', session }
  }

  return { kind: 'confirmation', user: data?.user ?? data }
}

export async function signInWithPassword(email: string, password: string): Promise<SupabaseSession> {
  const data = await request('/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: baseHeaders(),
    body: JSON.stringify({ email, password }),
  })
  const session: SupabaseSession = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
    user: data.user,
  }
  writeSession(session)
  return session
}

export async function refreshSession(session: SupabaseSession): Promise<SupabaseSession | null> {
  try {
    const data = await request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: baseHeaders(),
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    })
    const next: SupabaseSession = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
      user: data.user,
    }
    writeSession(next)
    return next
  } catch {
    writeSession(null)
    return null
  }
}

/** Returns a valid session, refreshing it when it is close to expiry. */
export async function getValidSession(): Promise<SupabaseSession | null> {
  const session = readSession()
  if (!session) return null
  const now = Math.floor(Date.now() / 1000)
  if (session.expires_at - now > 60) return session
  return refreshSession(session)
}

export async function signOutSupabase(): Promise<void> {
  const session = readSession()
  writeSession(null)
  if (!session || !authConfigured) return
  try {
    await fetch(`${supabaseUrl}/auth/v1/logout`, {
      method: 'POST',
      headers: baseHeaders(session.access_token),
    })
  } catch {
    /* clearing the local session is enough to sign out */
  }
}

export async function getAccessToken(): Promise<string | undefined> {
  const session = await getValidSession()
  return session?.access_token
}

/** Sends the real Supabase password-recovery email. */
export async function requestPasswordReset(email: string, redirectPath = '/reset-password'): Promise<void> {
  await request(`/auth/v1/recover?redirect_to=${encodeURIComponent(callbackUrl(redirectPath))}`, {
    method: 'POST',
    headers: baseHeaders(),
    body: JSON.stringify({ email }),
  })
}

/** Sets a new password for the signed-in (or recovery) session. */
export async function updatePassword(password: string): Promise<void> {
  const session = await getValidSession()
  if (!session) throw new Error('Open the reset link from your email again — this recovery session has expired.')
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'PUT',
    headers: baseHeaders(session.access_token),
    body: JSON.stringify({ password }),
  })
  if (!res.ok) throw new Error(await errorMessage(res))
}

/** Changes the signed-in account email through Supabase (confirmation email follows). */
export async function updateAccountEmail(email: string): Promise<void> {
  const session = await getValidSession()
  if (!session) throw new Error('Sign in before changing your email address.')
  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'PUT',
    headers: baseHeaders(session.access_token),
    body: JSON.stringify({ email }),
  })
  if (!res.ok) throw new Error(await errorMessage(res))
}
