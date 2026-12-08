import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import { apiService, type Role } from '../data/apiService'
import {
  OAUTH_REDIRECT_CODE, readSession, requestPasswordReset, signInWithOAuth,
  signInWithOAuthRedirect, signInWithPassword, takeOAuthRedirectError,
  takeOAuthRedirectMiss, type AuthSession,
} from '../data/authService'
import AuthShell, { GoogleMark } from '../components/AuthShell'
import { PRIMARY, REMEMBER_KEY, friendlyError, inputClass } from '../data/authUi'

type Mode = 'login' | 'reset'

/**
 * A provider redirect comes back as a full page load, so the reason it failed is
 * read once while this chunk evaluates — before the first render, no effect and no
 * extra pass needed. Popup sign-ins never touch this.
 */
const REDIRECT_ERROR = (() => {
  const code = takeOAuthRedirectError()
  if (code) return friendlyError({ code })
  if (takeOAuthRedirectMiss()) {
    return 'The Google window came back without finishing. Try again, or use “Continue in this tab” below.'
  }
  return ''
})()

/**
 * Sign-in page. Creating an account is its own page at /signup — this card only
 * signs in, resets a password, and links across. A visitor with no session sees
 * only this; signing in lands them on the dashboard.
 */
export default function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  /* Bounced here from a protected address: come back to it after signing in. */
  const requested = params.get('next')
  const nextPath = requested && requested.startsWith('/') && !requested.startsWith('//') ? requested : '/dashboard'
  const [mode, setMode] = useState<Mode>('login')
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
  const [error, setError] = useState(REDIRECT_ERROR)
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [redirecting, setRedirecting] = useState(false)

  /* Someone who already holds a session never sees this page. */
  useEffect(() => {
    if (readSession()) navigate(nextPath, { replace: true })
  }, [navigate, nextPath])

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
    navigate(nextPath, { replace: true })
  }

  const withGoogle = async () => {
    if (busy) return
    setError('')
    setNotice('')
    setGoogleBusy(true)
    try {
      enter(await signInWithOAuth('google'))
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

  /* The same provider without a window at all: the only path that survives a
     browser which closes a provider popup before it can hand a result back. */
  const withGoogleRedirect = async () => {
    if (busy) return
    setError('')
    setNotice('')
    setRedirecting(true)
    try {
      await signInWithOAuthRedirect('google')
    } catch (err) {
      if ((err as { code?: string } | null)?.code === OAUTH_REDIRECT_CODE) return
      setError(friendlyError(err))
      setRedirecting(false)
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

    setLoading(true)
    try {
      enter(await signInWithPassword(cleanEmail, password))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell variant="login">
      <h1 className="text-[26px] font-extrabold leading-tight text-[#1F2329]">
        {mode === 'reset' ? 'Reset your password' : 'Sign in'}
      </h1>

      <p className="mt-2 text-[13px] text-[#6B7280]">
        {mode === 'reset' ? (
          'Enter the email on your account and we send a secure reset link.'
        ) : (
          <>
            No account?{' '}
            <Link to="/signup" className="cursor-pointer font-semibold text-[#F4511E] hover:underline">
              Sign up here
            </Link>
          </>
        )}
      </p>

      {mode === 'login' && (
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

          <button
            type="button"
            onClick={() => void withGoogleRedirect()}
            disabled={busy}
            className="mt-2 w-full cursor-pointer text-center text-[11.5px] text-[#8A9099] underline underline-offset-2 transition hover:text-[#4B5563] disabled:cursor-wait disabled:opacity-60"
          >
            Google window closing on its own? Continue in this tab
          </button>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-[#E6E9EE]" />
            <span className="text-[12px] text-[#8A9099]">Or sign in by email</span>
            <span className="h-px flex-1 bg-[#E6E9EE]" />
          </div>
        </>
      )}

      <form onSubmit={submit} className="space-y-3.5">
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

        {mode === 'login' && (
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA1AB]" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={event => setPassword(event.target.value)}
              placeholder="Password"
              aria-label="Password"
              autoComplete="current-password"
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

        {mode === 'login' ? (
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
        ) : (
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); setNotice('') }}
            className="cursor-pointer text-[12.5px] font-semibold text-[#F4511E] hover:underline"
          >
            Back to log in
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
          style={{ background: PRIMARY }}
        >
          {loading
            ? <><Loader2 className="h-4 w-4 animate-spin" /> {mode === 'reset' ? 'Sending reset link…' : 'Signing you in…'}</>
            : mode === 'reset' ? 'Send reset link' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  )
}
