import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2, Lock, Mail, Shield } from 'lucide-react'
import { apiService, type Role } from '../data/apiService'
import {
  OAUTH_REDIRECT_CODE, readSession, requestPasswordReset, signInWithOAuth,
  signInWithPassword, signUpWithPassword, type AuthSession,
} from '../data/authService'

/** Left promo panel: the warehouse photo the site already ships, at full resolution. */
const HERO_IMAGE = '/products/warehouse.jpg'

/** "Remember me" keeps only the email on this device, never the password. */
const REMEMBER_KEY = 'sd.login.email'
const YEAR = new Date().getFullYear()

type Mode = 'login' | 'signup' | 'reset'

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.68-.06-1.33-.18-1.96H12v3.7h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.89-1.74 2.99-4.3 2.99-7.26z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.61-2.43l-3.23-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.75-5.59-4.1H3.06v2.58A10 10 0 0 0 12 22z" />
      <path fill="#FBBC05" d="M6.41 13.93a6 6 0 0 1 0-3.84V7.51H3.06a10 10 0 0 0 0 8.99l3.35-2.57z" />
      <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.86-2.86A9.6 9.6 0 0 0 12 2 10 10 0 0 0 3.06 7.51l3.35 2.58C7.2 7.73 9.4 5.98 12 5.98z" />
    </svg>
  )
}

function Brand({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-md" style={{ background: '#F4511E' }}>
        <Shield className="h-[18px] w-[18px] text-white" />
      </span>
      <span className={`text-[19px] font-extrabold leading-none tracking-tight ${light ? 'text-white' : 'text-[#1F2329]'}`}>
        SafeDropship
      </span>
    </div>
  )
}

function friendlyError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? ''
  const message = error instanceof Error ? error.message : String(error)
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'That email and password don’t match an account. Use “Forgot your password?” if you need a reset.'
  }
  if (code.includes('email-already-in-use')) return 'That email already has an account. Switch to Log in.'
  if (code.includes('weak-password')) return 'Use at least 6 characters for your password.'
  if (code.includes('invalid-email')) return 'Enter a valid email address.'
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return 'The Google window was closed before it finished. Click Google again — the previous attempt is not cancelled.'
  }
  if (code.includes('sign-in-in-progress')) return 'A sign-in window is already open. Finish it there.'
  if (code.includes('unauthorized-domain')) {
    return 'This domain is not authorised for Google sign-in in Firebase Console → Authentication → Settings → Authorized domains.'
  }
  if (code.includes('operation-not-allowed')) return 'Google sign-in is not enabled yet in Firebase Console → Authentication → Sign-in method.'
  if (code.includes('network-request-failed')) return 'Network problem reaching Firebase. Check your connection and try again.'
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a minute and try again.'
  return message
}

/**
 * Sign-in page, laid out the way CJdropshipping lays out theirs: a sharp photo
 * panel with the promise on the left, one white card with the form on the right.
 * A visitor with no session sees only this; signing in lands them on the
 * dashboard.
 */
export default function LoginPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  /* A remembered email is there on the first paint, before any password box. */
  const [email, setEmail] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBER_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [redirecting, setRedirecting] = useState(false)

  /* Someone who already holds a session never sees this page. */
  useEffect(() => {
    if (readSession()) navigate('/dashboard', { replace: true })
  }, [navigate])

  const busy = loading || googleBusy || redirecting

  const enter = (session: AuthSession) => {
    const meta = session.user.user_metadata
    const cleanEmail = session.user.email ?? ''
    try {
      if (remember && cleanEmail) window.localStorage.setItem(REMEMBER_KEY, cleanEmail)
      else window.localStorage.removeItem(REMEMBER_KEY)
    } catch {
      /* private mode: the sign-in itself still goes through */
    }
    apiService.auth.signIn({
      name: meta?.name ?? cleanEmail.split('@')[0] ?? 'Seller',
      email: cleanEmail,
      role: (meta?.role as Role) ?? 'seller',
      company: meta?.company,
    })
    navigate('/dashboard', { replace: true })
  }

  const withGoogle = async () => {
    if (busy) return
    setError('')
    setNotice('')
    setGoogleBusy(true)
    try {
      const session = await signInWithOAuth('google')
      enter(session)
    } catch (err) {
      /* Blocked popup: the page is redirecting, so the step must not disappear. */
      if ((err as { code?: string } | null)?.code === OAUTH_REDIRECT_CODE) {
        setRedirecting(true)
        return
      }
      setError(friendlyError(err))
      setGoogleBusy(false)
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setNotice('')
    const cleanEmail = email.trim()

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.')
      return
    }
    if (mode === 'reset') {
      setLoading(true)
      try {
        await requestPasswordReset(cleanEmail)
        setNotice(`Reset link sent to ${cleanEmail}. Open it on this device to set a new password.`)
      } catch (err) {
        setError(friendlyError(err))
      } finally {
        setLoading(false)
      }
      return
    }
    if (password.length < 6) {
      setError('Use at least 6 characters for your password.')
      return
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Add your name so your workspace can be created.')
      return
    }

    setLoading(true)
    try {
      if (mode === 'signup') {
        const session = await signUpWithPassword({
          email: cleanEmail,
          password,
          name: name.trim() || cleanEmail.split('@')[0],
          role: 'seller',
        })
        enter(session)
      } else {
        enter(await signInWithPassword(cleanEmail, password))
      }
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  const heading = mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Sign in'
  const subline = mode === 'reset'
    ? 'Enter the email on your account and we send a secure reset link.'
    : mode === 'signup'
      ? 'Already have an account? '
      : 'No account? '

  const inputClass =
    'w-full rounded-md border border-[#D9DDE3] bg-white px-3.5 py-3 text-[14px] text-[#1F2329] outline-none transition placeholder:text-[#9AA1AB] focus:border-[#F4511E] focus:ring-1 focus:ring-[#F4511E]'

  return (
    <div className="min-h-dvh bg-white text-[#1F2329] lg:flex">

      {/* ---- Promo panel, CJ-style: photo, logo on top, the promise at the bottom ---- */}
      <aside className="relative hidden overflow-hidden bg-[#0B1D3A] lg:block lg:w-[56%]">
        <img
          src={HERO_IMAGE}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,13,31,.62) 0%, rgba(6,13,31,.18) 34%, rgba(6,13,31,.16) 56%, rgba(6,13,31,.86) 100%)',
          }}
        />
        <div className="relative flex h-full flex-col justify-between px-10 py-9 xl:px-14 xl:py-11">
          <Brand light />

          <div className="text-white">
            <h2 className="max-w-[560px] text-[40px] font-extrabold leading-[1.14] tracking-tight xl:text-[48px]">
              Massive products,
              <br />
              you can source everything.
            </h2>
            <p className="mt-4 max-w-[440px] text-[14px] leading-relaxed text-white/85">
              Source from vetted suppliers, connect your store and ship worldwide —
              one account, blind-safe fulfilment, live tracking.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px] font-semibold text-white/90">
              <span>1M+ products</span>
              <span className="h-3 w-px bg-white/30" />
              <span>10+ global warehouses</span>
              <span className="h-3 w-px bg-white/30" />
              <span>120+ couriers</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ---- Form panel ---- */}
      <main className="flex min-h-dvh flex-1 flex-col bg-white px-5 py-7 sm:px-8 lg:min-h-0 lg:px-12 lg:py-9">
        <div className="lg:hidden">
          <Brand />
        </div>

        <div className="flex flex-1 items-center justify-center py-8 lg:py-0">
          <div className="w-full max-w-[404px]">
            <h1 className="text-[26px] font-extrabold leading-tight text-[#1F2329]">{heading}</h1>

            <p className="mt-2 text-[13px] text-[#6B7280]">
              {subline}
              {mode !== 'reset' && (
                <button
                  type="button"
                  onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(''); setNotice('') }}
                  className="cursor-pointer font-semibold text-[#F4511E] hover:underline"
                >
                  {mode === 'signup' ? 'Log in here' : 'Sign up here'}
                </button>
              )}
            </p>

            {mode !== 'reset' && (
              <>
                <button
                  type="button"
                  onClick={() => void withGoogle()}
                  disabled={busy}
                  className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-md border border-[#D9DDE3] bg-white px-4 py-3 text-[14px] font-semibold text-[#1F2329] transition hover:border-[#B9C0C9] hover:bg-[#FAFAFA] active:translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
                >
                  {googleBusy ? <Loader2 className="h-[18px] w-[18px] animate-spin text-[#6B7280]" /> : <GoogleMark />}
                  {redirecting ? 'Continuing in this window…' : googleBusy ? 'Connecting to Google…' : 'Sign in with Google'}
                </button>

                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-[#E6E9EE]" />
                  <span className="text-[12px] text-[#8A9099]">Or sign in by email</span>
                  <span className="h-px flex-1 bg-[#E6E9EE]" />
                </div>
              </>
            )}

            <form onSubmit={submit} className="space-y-3.5">
              {mode === 'signup' && (
                <input
                  value={name}
                  onChange={event => setName(event.target.value)}
                  placeholder="Full name"
                  aria-label="Full name"
                  autoComplete="name"
                  className={inputClass}
                />
              )}

              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA1AB]" />
                <input
                  type="email"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="Email address"
                  aria-label="Email address"
                  autoComplete="email"
                  className={`${inputClass} pl-10`}
                />
              </div>

              {mode !== 'reset' && (
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA1AB]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    placeholder={mode === 'signup' ? 'Create a password (6+ characters)' : 'Password'}
                    aria-label="Password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className={`${inputClass} pl-10 pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1.5 text-[#9AA1AB] hover:text-[#1F2329]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              )}

              {mode === 'login' && (
                <div className="flex items-center justify-between pt-0.5">
                  <label className="flex cursor-pointer select-none items-center gap-2 text-[12.5px] text-[#4B5563]">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={event => setRemember(event.target.checked)}
                      className="h-4 w-4 cursor-pointer rounded-[3px] border-[#C9CFD8] accent-[#F4511E]"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => { setMode('reset'); setError(''); setNotice('') }}
                    className="cursor-pointer text-[12.5px] font-semibold text-[#F4511E] hover:underline"
                  >
                    Forgot your password?
                  </button>
                </div>
              )}

              {mode !== 'login' && (
                <button
                  type="button"
                  onClick={() => { setMode('login'); setError(''); setNotice('') }}
                  className="cursor-pointer text-[12.5px] font-semibold text-[#F4511E] hover:underline"
                >
                  {mode === 'signup' ? 'Use an existing account' : 'Back to log in'}
                </button>
              )}

              {error && (
                <div className="rounded-md border border-[#F3C3B9] bg-[#FDF2EF] px-3 py-2 text-[12px] leading-relaxed text-[#B3261E]">
                  {error}
                </div>
              )}
              {notice && (
                <div className="rounded-md border border-[#BFE3CC] bg-[#F0FAF3] px-3 py-2 text-[12px] leading-relaxed text-[#126B36]">
                  {notice}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md py-3 text-[14.5px] font-bold text-white transition hover:brightness-95 active:translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
                style={{ background: '#F4511E' }}
              >
                {loading
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> {mode === 'reset' ? 'Sending reset link…' : 'Signing you in…'}</>
                  : mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}
              </button>
            </form>

            <p className="mt-4 text-[11.5px] leading-relaxed text-[#8A9099]">
              Secured by Firebase Auth. Nothing in the workspace is reachable without signing in.
            </p>
          </div>
        </div>

        <p className="text-center text-[11px] text-[#9AA1AB]">
          © {YEAR} SafeDropship — account-safe global dropshipping
        </p>
      </main>
    </div>
  )
}
