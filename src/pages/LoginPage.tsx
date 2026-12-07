import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, Shield } from 'lucide-react'
import { apiService, type Role } from '../data/apiService'
import {
  OAUTH_REDIRECT_CODE, readSession, requestPasswordReset, signInWithOAuth,
  signInWithPassword, signUpWithPassword, type AuthSession,
} from '../data/authService'
import { useLiteMode } from '../premium/network'

/** The sharpest rendition Pexels serves for this clip: no upscaling, no blur. */
const LOGIN_CLIP = 'https://videos.pexels.com/video-files/8155850/8155850-hd_1920_1080_25fps.mp4'

type Mode = 'login' | 'signup' | 'reset'

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.68-.06-1.33-.18-1.96H12v3.7h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.89-1.74 2.99-4.3 2.99-7.26z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.61-2.43l-3.23-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.75-5.59-4.1H3.06v2.58A10 10 0 0 0 12 22z" />
      <path fill="#FBBC05" d="M6.41 13.93a6 6 0 0 1 0-3.84V7.51H3.06a10 10 0 0 0 0 8.99l3.35-2.57z" />
      <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.86-2.86A9.6 9.6 0 0 0 12 2 10 10 0 0 0 3.06 7.51l3.35 2.58C7.2 7.73 9.4 5.98 12 5.98z" />
    </svg>
  )
}

function friendlyError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? ''
  const message = error instanceof Error ? error.message : String(error)
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'That email and password don’t match an account. Use “Forgot password?” if you need a reset.'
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
 * The door of the site, in a light CJ-style layout: a sharp HD café visual on the
 * left, one clean white card on the right, and nothing else. A visitor with no
 * session sees only this; signing in lands them straight on the dashboard.
 */
export default function LoginPage() {
  const navigate = useNavigate()
  const lite = useLiteMode()
  const [mode, setMode] = useState<Mode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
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
    apiService.auth.signIn({
      name: meta?.name ?? (session.user.email ?? '').split('@')[0] ?? 'Seller',
      email: session.user.email ?? '',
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

  const heading = mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Log in to your dashboard'

  return (
    <div className="min-h-dvh bg-[#F4F6FA] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: '#F4511E' }}>
              <Shield className="h-5 w-5 text-white" />
            </span>
            <span className="text-lg font-extrabold tracking-tight">SafeDropship</span>
          </div>
          <button
            type="button"
            onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(''); setNotice('') }}
            className="cursor-pointer rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-[#F4511E] hover:text-[#F4511E]"
          >
            {mode === 'signup' ? 'I already have an account' : 'Create an account'}
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1240px] gap-6 px-4 py-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-6 lg:py-10">
        {/* Sharp HD footage, uncropped by blur or a dark veil. */}
        <section className="relative hidden min-h-[540px] overflow-hidden rounded-2xl bg-slate-900 shadow-sm lg:block">
          {lite ? (
            <div className="h-full w-full bg-gradient-to-br from-slate-800 via-slate-900 to-black" />
          ) : (
            <video
              className="h-full w-full object-cover"
              src={LOGIN_CLIP}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              controls={false}
              disablePictureInPicture
              tabIndex={-1}
              aria-hidden="true"
            />
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/25 to-transparent p-6 pt-16 text-white">
            <p className="text-xl font-extrabold leading-snug">Your suppliers, one clean workspace.</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-white/85">
              Sign in and the dashboard opens — sourcing, orders and blind-safe shipping in one place.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_12px_40px_rgba(15,23,42,.08)] lg:p-8">
          <h1 className="text-[22px] font-extrabold leading-tight">{heading}</h1>
          <p className="mt-1 text-[12.5px] text-slate-500">
            {mode === 'reset'
              ? 'We email you a secure link to set a new password.'
              : 'Use Google or your email — you land straight on the dashboard.'}
          </p>

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                onClick={() => void withGoogle()}
                disabled={busy}
                className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50 active:translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
              >
                {googleBusy ? <Loader2 className="h-4 w-4 animate-spin text-slate-500" /> : <GoogleMark />}
                {redirecting ? 'Continuing in this window…' : googleBusy ? 'Connecting to Google…' : 'Continue with Google'}
              </button>
              <div className="my-5 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                <span className="h-px flex-1 bg-slate-200" /> or continue with email <span className="h-px flex-1 bg-slate-200" />
              </div>
            </>
          )}

          <form onSubmit={submit} className="space-y-3.5">
            {mode === 'signup' && (
              <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                Your name
                <input
                  value={name}
                  onChange={event => setName(event.target.value)}
                  placeholder="Alex Miller"
                  autoComplete="name"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#F4511E] focus:ring-2 focus:ring-orange-100"
                />
              </label>
            )}

            <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
              Email
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  autoComplete="email"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#F4511E] focus:ring-2 focus:ring-orange-100"
                />
              </div>
            </label>

            {mode !== 'reset' && (
              <label className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
                Password
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-10 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#F4511E] focus:ring-2 focus:ring-orange-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
            )}

            <div className="flex items-center justify-between text-[11.5px]">
              {mode === 'login' ? (
                <button type="button" onClick={() => { setMode('reset'); setError(''); setNotice('') }} className="cursor-pointer font-semibold text-slate-600 hover:text-[#F4511E]">
                  Forgot password?
                </button>
              ) : (
                <button type="button" onClick={() => { setMode('login'); setError(''); setNotice('') }} className="cursor-pointer font-semibold text-slate-600 hover:text-[#F4511E]">
                  Back to log in
                </button>
              )}
              <button type="button" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(''); setNotice('') }} className="cursor-pointer font-semibold text-slate-600 hover:text-[#F4511E]">
                {mode === 'signup' ? 'Log in instead' : 'Sign up instead'}
              </button>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-700">{error}</div>
            )}
            {notice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11.5px] text-emerald-700">{notice}</div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg py-3 text-sm font-bold text-white transition active:translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
              style={{ background: '#F4511E' }}
            >
              {loading
                ? <><Loader2 className="h-4 w-4 animate-spin" /> {mode === 'reset' ? 'Sending reset link…' : 'Signing you in…'}</>
                : <>{mode === 'signup' ? 'Create free account' : mode === 'reset' ? 'Send reset link' : 'Log in'} <ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>

          <p className="mt-4 text-[10.5px] leading-relaxed text-slate-500">
            Secured by Firebase Auth. Nothing in the workspace is reachable without signing in.
          </p>
        </section>
      </main>
    </div>
  )
}
