import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import { apiService, type Role } from '../data/apiService'
import {
  OAUTH_REDIRECT_CODE, readSession, signInWithOAuth, signInWithOAuthRedirect,
  signUpWithPassword, takeOAuthRedirectError, takeOAuthRedirectMiss, type AuthSession,
} from '../data/authService'
import AuthShell, { GoogleMark } from '../components/AuthShell'
import { PRIMARY, REMEMBER_KEY, friendlyError, inputClass } from '../data/authUi'

/**
 * Account creation, the way CJdropshipping keeps it separate from sign-in: the
 * same photo panel and card, one page of its own at /signup. A finished signup
 * lands straight on the dashboard — there is no extra "welcome" step.
 */
/**
 * A provider redirect comes back as a full page load, so the reason it failed is
 * read once while this chunk evaluates — before the first render, no effect and no
 * extra pass needed. Popup sign-ups never touch this.
 */
const REDIRECT_ERROR = (() => {
  const code = takeOAuthRedirectError()
  if (code) return friendlyError({ code })
  if (takeOAuthRedirectMiss()) {
    return 'The Google window came back without finishing. Try again, or use “Continue in this tab” below.'
  }
  return ''
})()

export default function SignupPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  /* Signing up from a protected address lands on that address, not the dashboard. */
  const requested = params.get('next')
  const nextPath = requested && requested.startsWith('/') && !requested.startsWith('//') ? requested : '/dashboard'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState(REDIRECT_ERROR)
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
      /* The new account's email is remembered so the login box is pre-filled later. */
      if (cleanEmail) window.localStorage.setItem(REMEMBER_KEY, cleanEmail)
    } catch {
      /* private mode: the account itself is still created */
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
    const cleanEmail = email.trim()

    if (!name.trim()) {
      setError('Add your name so your workspace can be created.')
      return
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length < 6) {
      setError('Use at least 6 characters for your password.')
      return
    }

    setLoading(true)
    try {
      const session = await signUpWithPassword({
        email: cleanEmail,
        password,
        name: name.trim(),
        role: 'seller',
      })
      enter(session)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      variant="signup"
      headline={<>Start sourcing today,<br />sell to the whole world.</>}
      blurb="Create a free SafeDropship account to compare vetted suppliers, price products landed, and fulfil every order with blind-safe shipping."
      stats={['Free to join', 'No setup fee', '120+ couriers']}
    >
      <h1 className="text-[26px] font-extrabold leading-tight text-[#1F2329]">Create your account</h1>

      <p className="mt-2 text-[13px] text-[#6B7280]">
        Already have an account?{' '}
        <Link to="/login" className="cursor-pointer font-semibold text-[#F4511E] hover:underline">
          Log in here
        </Link>
      </p>

      <button
        type="button"
        onClick={() => void withGoogle()}
        disabled={busy}
        className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-md border border-[#D9DDE3] bg-white px-4 py-3 text-[14px] font-semibold text-[#1F2329] transition hover:border-[#B9C0C9] hover:bg-[#FAFAFA] active:translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
      >
        {googleBusy ? <Loader2 className="h-[18px] w-[18px] animate-spin text-[#6B7280]" /> : <GoogleMark />}
        {redirecting ? 'Continuing in this window…' : googleBusy ? 'Connecting to Google…' : 'Sign up with Google'}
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
        <span className="text-[12px] text-[#8A9099]">Or sign up by email</span>
        <span className="h-px flex-1 bg-[#E6E9EE]" />
      </div>

      <form onSubmit={submit} className="space-y-3.5">
        <input
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Full name"
          aria-label="Full name"
          autoComplete="name"
          className={inputClass}
        />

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

        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA1AB]" />
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={event => setPassword(event.target.value)}
            placeholder="Create a password (6+ characters)"
            aria-label="Password"
            autoComplete="new-password"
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

        {error && (
          <div className="rounded-md border border-[#F3C3B9] bg-[#FDF2EF] px-3 py-2 text-[12px] leading-relaxed text-[#B3261E]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md py-3 text-[14.5px] font-bold text-white transition hover:brightness-95 active:translate-y-[1px] disabled:cursor-wait disabled:opacity-70"
          style={{ background: PRIMARY }}
        >
          {loading
            ? <><Loader2 className="h-4 w-4 animate-spin" /> Creating your account…</>
            : 'Create account'}
        </button>
      </form>
    </AuthShell>
  )
}
