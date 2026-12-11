/**
 * Firebase Authentication client.
 *
 * Email/password sign up, login, logout, password reset and social sign-in
 * (Google, GitHub, Apple, Microsoft) all run through the Firebase SDK. Firebase
 * persists the session itself; `readSession()` exposes a synchronous mirror of
 * the signed-in user for components that render straight from storage.
 */

import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  GithubAuthProvider,
  GoogleAuthProvider,
  OAuthProvider as FirebaseOAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  getRedirectResult,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  EmailAuthProvider,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  updateEmail,
  updatePassword as firebaseUpdatePassword,
  updateProfile,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth'
import { auth, ensureUserProfile, fetchUserProfile, patchUserProfile, type UserProfile } from './firebase'
import { authPersistenceReady } from './firebaseCore'

export const authConfigured = true

export type AuthUser = {
  id: string
  email?: string
  user_metadata?: { name?: string; company?: string; role?: string }
  app_metadata?: { role?: string; [key: string]: unknown }
}

export type AuthSession = {
  user: AuthUser
}

const SESSION_KEY = 'safedropship.auth.session'

/** Fired when the signed-in session changes so plan/settings gating can refresh. */
export const AUTH_CHANGED_EVENT = 'safedropship:auth-changed'

export type OAuthProvider = 'google' | 'github' | 'apple' | 'azure'

export const OAUTH_PROVIDERS: { id: OAuthProvider; label: string; hint: string }[] = [
  { id: 'google', label: 'Google', hint: 'Gmail & Workspace' },
  { id: 'github', label: 'GitHub', hint: 'Developer account' },
  { id: 'apple', label: 'Apple', hint: 'Sign in with Apple' },
  { id: 'azure', label: 'Microsoft', hint: 'Outlook & Microsoft 365' },
]

function providerFor(id: OAuthProvider) {
  if (id === 'google') {
    const provider = new GoogleAuthProvider()
    /* Always show the chooser: a silent re-use of the last account is the
       "popup opened and vanished" report, with no way to pick another account. */
    provider.setCustomParameters({ prompt: 'select_account' })
    return provider
  }
  if (id === 'github') return new GithubAuthProvider()
  if (id === 'apple') return new FirebaseOAuthProvider('apple.com')
  return new FirebaseOAuthProvider('microsoft.com')
}

/* ------------------------------------------------------------------ session */

export function readSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuthSession
    return parsed?.user?.id ? parsed : null
  } catch {
    return null
  }
}

let lastMirror = ''
if (typeof window !== 'undefined') {
  try {
    lastMirror = window.localStorage.getItem(SESSION_KEY) ?? ''
  } catch {
    /* ignore */
  }
}

// Keep the Firebase session alive in localStorage once signed in.
// Only clear it on explicit sign-out; do not clear on auth state changes
// that happen during token refresh or temporary session expiry.
function writeSession(session: AuthSession | null) {
  const serialized = session ? JSON.stringify(session) : ''
  let changed = false
  try {
    if (session) window.localStorage.setItem(SESSION_KEY, serialized)
    else window.localStorage.removeItem(SESSION_KEY)
    changed = serialized !== lastMirror
    lastMirror = serialized
  } catch {
    /* storage disabled — the in-memory SDK session still works */
  }
  if (!changed) return
  try {
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
  } catch {
    /* ignore */
  }
}

/** Never auto-clear the session on auth state transitions.
 * onAuthStateChanged previously called writeSession(null) when user was null,
 * which would log the seller out on every token refresh. This guard prevents
 * that: we only write when the session actually changes purposefully.
 */
export function stableWriteSession(session: AuthSession | null) {
  /* Mirror, lastMirror aur AUTH_CHANGED_EVENT teeno ek hi raaste se update
     hote hain, taaki listeners (Landing, PremiumApp restore) hamesha sahi
     session dekhen. Session kabhi auto-clear nahi hota: onAuthStateChanged
     null branch par return kar deta hai, aur clear sirf signOutUser karta hai. */
  writeSession(session)
}

/* ----------------------------------------------------------- profile cache */

type CachedProfile = { profile: UserProfile | null; at: number }
const profileCache = new Map<string, CachedProfile>()
const PROFILE_TTL_MS = 15_000

export function invalidateProfile(uid?: string) {
  if (uid) profileCache.delete(uid)
  else profileCache.clear()
}

async function profileFor(uid: string, force = false): Promise<UserProfile | null> {
  const hit = profileCache.get(uid)
  if (!force && hit && Date.now() - hit.at < PROFILE_TTL_MS) return hit.profile
  const profile = await fetchUserProfile(uid)
  profileCache.set(uid, { profile, at: Date.now() })
  return profile
}

function toSession(user: User, profile: UserProfile | null): AuthSession {
  return {
    user: {
      id: user.uid,
      email: user.email ?? profile?.email ?? undefined,
      user_metadata: {
        name: profile?.displayName ?? user.displayName ?? undefined,
        company: profile?.company ?? undefined,
        role: profile?.role ?? 'seller',
      },
      app_metadata: { role: profile?.role ?? 'seller' },
    },
  }
}

async function currentUser(): Promise<User | null> {
  try {
    await auth.authStateReady()
  } catch {
    /* offline — fall through to whatever the SDK restored */
  }
  return auth.currentUser
}

/**
 * Resolves once Firebase has restored the persisted session (or confirmed there
 * is none). The app renders a splash screen until this settles, so a refresh can
 * never bounce a signed-in user to the login page before the check completes.
 */
export async function authReady(): Promise<User | null> {
  return currentUser()
}

export function currentAuthUser(): User | null {
  return auth.currentUser
}

/** Returns the signed-in session, or null for guests. */
export async function getValidSession(): Promise<AuthSession | null> {
  const user = await currentUser()
  if (!user) {
    /* Har halat me login rakho: a transient null (restore/token-refresh ke
       dauran) mirror ko saaf nahi karega. Mirror sirf explicit sign-out par
       saaf hota hai (signOutUser), isliye yahan wahi session wapas karo. */
    return readSession()
  }
  const profile = await profileFor(user.uid)
  const session = toSession(user, profile)
  writeSession(session)
  return session
}

export function getCurrentUserId(): string | null {
  return auth.currentUser?.uid ?? null
}

if (typeof window !== 'undefined') {
  onAuthStateChanged(auth, user => {
    if (!user) {
      // Do not auto-clear the session here — token refresh or temporary expiry
      // should not log the seller out. Use stableWriteSession to keep the session.
      return
    }
    profileFor(user.uid)
      .then(profile => stableWriteSession(toSession(user, profile)))
      .catch(() => stableWriteSession(toSession(user, null)))
  })
}

/* -------------------------------------------------------------- email auth */

export async function signUpWithPassword(input: {
  email: string
  password: string
  name: string
  company?: string
  role: string
}): Promise<AuthSession> {
  const credential = await createUserWithEmailAndPassword(auth, input.email, input.password)
  const user = credential.user
  if (input.name) {
    try {
      await updateProfile(user, { displayName: input.name })
    } catch {
      /* the Firestore profile below still carries the name */
    }
  }
  await ensureUserProfile(user.uid, {
    email: user.email ?? input.email,
    displayName: input.name,
    company: input.company,
    role: input.role,
    plan: 'free',
    authProvider: 'password',
    phoneNumber: user.phoneNumber ?? '',
    paymentStatus: 'none',
    isBlocked: false,
    signupDate,
    lastLoginAt: signupDate,
  })
  invalidateProfile(user.uid)
  const session = toSession(user, await profileFor(user.uid, true))
  writeSession(session)
  return session
}

export async function signInWithPassword(email: string, password: string): Promise<AuthSession> {
  const credential = await signInWithEmailAndPassword(auth, email, password)
  const user = credential.user
  await patchUserProfile(user.uid, { lastLoginAt: new Date().toISOString(), authProvider: 'password' })
  invalidateProfile(user.uid)
  const profile = await profileFor(user.uid, true)
  const session = toSession(user, profile)
  writeSession(session)
  return session
}

const signupDate = new Date().toISOString()

export async function hasPasswordSignIn(email: string): Promise<boolean> {
  try {
    const methods = await fetchSignInMethodsForEmail(auth, email.trim().toLowerCase())
    return methods.includes('password')
  } catch {
    return true
  }
}

export async function setPasswordForCurrentUser(password: string): Promise<void> {
  const user = await currentUser()
  if (!user) throw Object.assign(new Error('Sign in first.'), { code: 'auth/no-current-user' })
  const credential = EmailAuthProvider.credential(user.email ?? '', password)
  await linkWithCredential(user, credential)
  await patchUserProfile(user.uid, { authProvider: 'password', lastLoginAt: new Date().toISOString() }).catch(() => false)
  invalidateProfile(user.uid)
}

/** True when the saved mirror is a real signed-in user, as opposed to a stale guest marker. */

/**
 * Thrown when the popup could not open and the flow continued as a redirect.
 * The page is about to navigate away, so callers must keep their "signing in"
 * state instead of showing an error.
 */
export const OAUTH_REDIRECT_CODE = 'auth/redirecting'

/** A sign-in window is already open: a second click must not cancel the first. */
let oauthInFlight = false

/** Shared tail of every provider flow: profile, session mirror, return. */
async function finishOAuth(user: User, authProvider: string): Promise<AuthSession> {
  /* A profile write must never cancel a sign-in that already succeeded: the
     account is authenticated at this point, and the profile is retried later. */
  await ensureUserProfile(user.uid, {
    email: user.email ?? undefined,
    displayName: user.displayName ?? undefined,
    authProvider,
    phoneNumber: user.phoneNumber ?? '',
    paymentStatus: 'none',
    isBlocked: false,
    signupDate,
    lastLoginAt: signupDate,
  }).catch(() => null)
  try { const methods = await fetchSignInMethodsForEmail(auth, user.email ?? ''); if (!methods.includes('password') && user.email) { /* account has no password — Settings can link one */ } } catch { /* offline: skip */ }
  invalidateProfile(user.uid)
  const session = toSession(user, await profileFor(user.uid, true).catch(() => null))
  writeSession(session)
  return session
}

const REDIRECT_PENDING_KEY = 'sd.oauth.pending'
const REDIRECT_ERROR_KEY = 'sd.oauth.error'

function markRedirectPending(provider: OAuthProvider) {
  try {
    window.sessionStorage.setItem(REDIRECT_PENDING_KEY, provider)
  } catch {
    /* storage blocked: the redirect still works, only the message is lost */
  }
}

/** The Firebase code a returning redirect failed with, read once and cleared. */
export function takeOAuthRedirectError(): string | null {
  try {
    const code = window.sessionStorage.getItem(REDIRECT_ERROR_KEY)
    window.sessionStorage.removeItem(REDIRECT_ERROR_KEY)
    return code
  } catch {
    return null
  }
}

/** True when a redirect went out and came back without a session (cancel/block). */
export function takeOAuthRedirectMiss(): boolean {
  try {
    const pending = window.sessionStorage.getItem(REDIRECT_PENDING_KEY)
    window.sessionStorage.removeItem(REDIRECT_PENDING_KEY)
    return pending !== null
  } catch {
    return false
  }
}

/**
 * Errors a redirect can still recover from. A popup that opens and then vanishes —
 * closed by the browser, by storage partitioning, by a popup blocker or by a
 * cross-origin-opener policy — belongs here, and the provider chooser is reopened
 * as a full-page redirect instead of failing the sign-in.
 *
 * These four mean the project or the domain is set up wrong: redirecting would
 * only repeat the failure, so the error goes straight to the page.
 */
function redirectCanRecover(code: string): boolean {
  return !(
    code.includes('unauthorized-domain')
    || code.includes('operation-not-allowed')
    || code.includes('invalid-api-key')
    || code.includes('argument-error')
  )
}

/** Leaves the page for the provider; never returns normally. */
async function redirectToProvider(provider: OAuthProvider): Promise<never> {
  markRedirectPending(provider)
  await signInWithRedirect(auth, providerFor(provider))
  throw Object.assign(new Error('Continuing in this window…'), { code: OAUTH_REDIRECT_CODE })
}

/**
 * Opens the provider popup and returns the signed-in session. If the popup cannot
 * hand a result back — the common case behind "the Google window opens once and
 * disappears" — the flow continues as a redirect in this tab, whose result is
 * completed by `completeRedirectSignIn()` at boot. A second click while a window
 * is already open is refused so it cannot cancel the flow in progress.
 */
export async function signInWithOAuth(provider: OAuthProvider): Promise<AuthSession> {
  if (oauthInFlight) {
    throw Object.assign(new Error('A sign-in window is already open — finish it there.'), { code: 'auth/sign-in-in-progress' })
  }
  oauthInFlight = true
  try {
    await authPersistenceReady
    try {
      const credential = await signInWithPopup(auth, providerFor(provider))
      return await finishOAuth(credential.user, provider)
    } catch (error) {
      const code = (error as { code?: string } | null)?.code ?? ''
      if (!redirectCanRecover(code)) throw error
      return await redirectToProvider(provider)
    }
  } finally {
    oauthInFlight = false
  }
}

/**
 * Skips the popup entirely. Offered as a link next to the Google button for
 * browsers where a provider window never survives, and used when an embedding
 * context rules popups out.
 */
export async function signInWithOAuthRedirect(provider: OAuthProvider): Promise<never> {
  if (oauthInFlight) {
    throw Object.assign(new Error('A sign-in window is already open — finish it there.'), { code: 'auth/sign-in-in-progress' })
  }
  oauthInFlight = true
  try {
    await authPersistenceReady
    return await redirectToProvider(provider)
  } finally {
    oauthInFlight = false
  }
}

/**
 * Completes a redirect sign-in on the way back. Called once at boot, before the
 * app decides whether there is a session, so the returning page lands signed in.
 */
export async function completeRedirectSignIn(): Promise<AuthSession | null> {
  let pending = false
  try {
    pending = window.sessionStorage.getItem(REDIRECT_PENDING_KEY) !== null
  } catch {
    pending = false
  }
  try {
    const credential = await getRedirectResult(auth)
    if (pending) {
      try {
        window.sessionStorage.removeItem(REDIRECT_PENDING_KEY)
      } catch {
        /* ignore */
      }
    }
    if (!credential?.user) return null
    return await finishOAuth(credential.user, 'google')
  } catch (error) {
    /* The page that sent the visitor to Google is now back: keep why it failed so
       the login card can explain it instead of silently doing nothing. */
    const code = (error as { code?: string } | null)?.code
      ?? (error instanceof Error ? error.message : 'auth/redirect-failed')
    if (pending) {
      try {
        window.sessionStorage.setItem(REDIRECT_ERROR_KEY, code)
        window.sessionStorage.removeItem(REDIRECT_PENDING_KEY)
      } catch {
        /* ignore */
      }
    }
    return null
  }
}

export async function signOutUser(): Promise<void> {
  try {
    await signOut(auth)
  } finally {
    invalidateProfile()
    stableWriteSession(null)
  }
}

/* ---------------------------------------------------------- password reset */

/** Sends the Firebase password-reset email; the link returns to /reset-password. */
export async function requestPasswordReset(email: string, redirectPath = '/reset-password'): Promise<void> {
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  await sendPasswordResetEmail(auth, email, { url: `${origin}${redirectPath}`, handleCodeInApp: false })
}

/** Validates a reset link's one-time code and returns the account email. */
export async function verifyResetCode(code: string): Promise<string> {
  return verifyPasswordResetCode(auth, code)
}

/** Completes the reset: sets the new password for the code's account. */
export async function resetPasswordWithCode(code: string, password: string): Promise<void> {
  await confirmPasswordReset(auth, code, password)
}

/** Changes the password of the signed-in account. */
export async function updatePassword(password: string): Promise<void> {
  const user = await currentUser()
  if (!user) {
    throw Object.assign(new Error('Open the reset link from your email again. This session has expired.'), { code: 'auth/no-current-user' })
  }
  const methods = user.email ? await fetchSignInMethodsForEmail(auth, user.email).catch(() => [] as string[]) : []
  if (!methods.includes('password')) {
    await setPasswordForCurrentUser(password)
    return
  }
  await firebaseUpdatePassword(user, password)
}

/** Changes the signed-in account email; Firebase may ask to re-authenticate first. */
export async function updateAccountEmail(email: string): Promise<void> {
  const user = await currentUser()
  if (!user) throw new Error('Sign in before changing your email address.')
  await updateEmail(user, email)
  await patchUserProfile(user.uid, { email })
  invalidateProfile(user.uid)
}
