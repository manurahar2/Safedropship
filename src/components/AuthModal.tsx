import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight, CheckCircle2, Eye, EyeOff, Factory, Loader2, Lock, Mail,
  Shield, ShieldCheck, Sparkles, Warehouse, X,
} from 'lucide-react'
import { apiService, type Role } from '../data/apiService'
import PhoneSignIn from './PhoneSignIn'
import {
  OAUTH_PROVIDERS, OAUTH_REDIRECT_CODE, requestPasswordReset, signInWithOAuth, signInWithPassword,
  signUpWithPassword, type OAuthProvider,
} from '../data/authService'

type Mode = 'signup' | 'login' | 'reset'

const roleOptions: { id: Role; label: string; icon: typeof Shield }[] = [
  { id: 'seller', label: 'Seller', icon: Shield },
  { id: 'supplier', label: 'Supplier', icon: Factory },
  { id: 'prep', label: '3PL prep', icon: Warehouse },
]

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

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55v-2.1c-3.2.7-3.88-1.36-3.88-1.36-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.18-1.49 3.14-1.18 3.14-1.18.63 1.59.24 2.76.12 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .3.2.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5z" />
    </svg>
  )
}

function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M16.36 12.72c.02 2.6 2.28 3.46 2.31 3.47-.02.06-.36 1.24-1.2 2.45-.72 1.05-1.47 2.1-2.65 2.12-1.16.02-1.53-.69-2.86-.69-1.32 0-1.73.67-2.83.71-1.13.04-2-1.13-2.72-2.17-1.48-2.13-2.61-6.02-1.09-8.65.75-1.3 2.1-2.13 3.56-2.15 1.12-.02 2.18.75 2.86.75.69 0 1.98-.93 3.34-.79.57.02 2.17.23 3.2 1.73-.08.05-1.9 1.12-1.88 3.22M14.2 4.9c.61-.74 1.02-1.76.91-2.79-.88.04-1.95.59-2.58 1.33-.56.65-1.05 1.7-.92 2.7.98.08 1.98-.5 2.59-1.24" />
    </svg>
  )
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path fill="#F25022" d="M2 2h9.5v9.5H2z" />
      <path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" />
      <path fill="#00A4EF" d="M2 12.5h9.5V22H2z" />
      <path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" />
    </svg>
  )
}

const marks: Record<OAuthProvider, () => React.JSX.Element> = {
  google: GoogleMark,
  github: GitHubMark,
  apple: AppleMark,
  azure: MicrosoftMark,
}

function friendlyAuthError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? ''
  const message = error instanceof Error ? error.message : String(error)
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) {
    return 'That email and password don’t match an account. Use “Forgot password?” if you need a reset.'
  }
  if (code.includes('email-already-in-use')) return 'That email already has an account. Switch to the Log in tab.'
  if (code.includes('weak-password')) return 'Use at least 6 characters for your password.'
  if (code.includes('invalid-email')) return 'Enter a valid email address.'
  if (code.includes('operation-not-allowed')) {
    return 'That sign-in method is not enabled yet. Turn it on in Firebase Console → Authentication → Sign-in method.'
  }
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return 'The sign-in window was closed before finishing. Try again.'
  }
  if (code.includes('popup-blocked')) return 'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.'
  if (code.includes('account-exists-with-different-credential')) {
    return 'That email already signed up with another method. Log in that way first, then link this provider.'
  }
  if (code.includes('requires-recent-login')) return 'For security, log in again before changing account details.'
  if (code.includes('api-key-not-valid') || code.includes('invalid-api-key')) {
    return 'Firebase rejected this project’s API key. Check Firebase Console → Project settings → Your apps for the correct web API key, and allow the Identity Toolkit API on it.'
  }
  if (code.includes('too-many-requests')) return 'Too many attempts. Wait a minute and try again.'
  if (code.includes('network-request-failed')) return 'Network problem reaching Firebase. Check your connection and try again.'
  return message
}

export default function AuthModal({
  initialRole = 'seller',
  initialMode = 'signin',
  nextPath = '/dashboard',
  inline = false,
  onClose,
}: {
  initialRole?: Role
  initialMode?: 'signin' | 'signup'
  nextPath?: string
  /** Renders the card itself, without the overlay, for the dedicated login page. */
  inline?: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>(initialMode === 'signup' ? 'signup' : 'login')
  const [role, setRole] = useState<Role>(initialRole)
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [oauth, setOauth] = useState<OAuthProvider | null>(null)

  const destination = nextPath.startsWith('/') ? nextPath : '/dashboard'
  const busy = loading || oauth !== null

  const finish = (resultRole: Role) => {
    navigate(resultRole === 'seller' ? destination : `/dashboard?role=${resultRole}`)
  }

  const startOAuth = async (provider: OAuthProvider) => {
    setError('')
    setNotice('')
    setOauth(provider)
    try {
      const session = await signInWithOAuth(provider)
      const meta = session.user.user_metadata
      const sessionRole = (meta?.role as Role) ?? 'seller'
      apiService.auth.signIn({
        name: meta?.name ?? session.user.email?.split('@')[0] ?? 'Seller',
        email: session.user.email ?? '',
        role: sessionRole,
        company: meta?.company,
      })
      finish(sessionRole)
    } catch (err) {
      /* The provider window was blocked and the page is redirecting instead:
         keep the busy state, so the sign-in step never appears to vanish. */
      if ((err as { code?: string } | null)?.code === OAUTH_REDIRECT_CODE) return
      setError(friendlyAuthError(err))
      setOauth(null)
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
        setError(friendlyAuthError(err))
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
          company: company.trim() || undefined,
          role,
        })
        const meta = session.user.user_metadata
        apiService.auth.signIn({
          name: meta?.name ?? (name.trim() || cleanEmail.split('@')[0]),
          email: session.user.email ?? cleanEmail,
          role: (meta?.role as Role) ?? role,
          company: meta?.company ?? (company.trim() || undefined),
        })
        finish((meta?.role as Role) ?? role)
        return
      }

      const session = await signInWithPassword(cleanEmail, password)
      const meta = session.user.user_metadata
      const sessionRole = (meta?.role as Role) ?? role
      apiService.auth.signIn({
        name: meta?.name ?? cleanEmail.split('@')[0],
        email: session.user.email ?? cleanEmail,
        role: sessionRole,
        company: meta?.company,
      })
      finish(sessionRole)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setLoading(false)
    }
  }

  const panel = (
      <div
        className="glass-card grid max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl md:grid-cols-[0.85fr_1.15fr]"
        onClick={event => event.stopPropagation()}
      >
        {/* Brand panel */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slateblue-600/40 via-navy-900 to-maroon-700/50 p-6 md:flex">
          <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-maroon-600/25 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg maroon-btn">
                <Shield className="h-5 w-5 text-white" />
              </div>
              <span className="text-lg font-bold">SafeDropship</span>
            </div>
            <div className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.18em] text-amber-300">
              <Sparkles className="h-3 w-3" /> Ultra Premium Dropshipping
            </div>
            <h2 className="mt-3 text-2xl font-extrabold leading-tight">
              One account.<br />Zero account risk.
            </h2>
            <p className="mt-3 max-w-[260px] text-xs leading-relaxed text-slate-300">
              Blind-safe by default: no supplier logo, no invoice and no promo insert ever reaches your buyer.
            </p>
            <ul className="mt-6 space-y-2.5">
              {[
                'Escrow-protected supplier orders',
                'Valid-tracking gatekeeper on every parcel',
                '11 marketplaces synced from one workspace',
              ].map(point => (
                <li key={point} className="flex items-start gap-2 text-xs text-slate-200">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" /> {point}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative mt-6 flex items-center gap-2 text-[10px] text-slate-400">
            <Lock className="h-3 w-3 text-emerald-400" /> Secured by Firebase Auth · 100% marketplace policy safe
          </div>
        </div>

        {/* Form panel */}
        <div className="p-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-maroon-500">
                {mode === 'reset' ? 'Password recovery' : 'SafeDropship account'}
              </div>
              <h3 className="mt-1 text-lg font-bold">
                {mode === 'signup' ? 'Create your account' : mode === 'login' ? 'Log in to your workspace' : 'Reset your password'}
              </h3>
            </div>
            {!inline && (
              <button onClick={onClose} className="rounded p-1 hover:bg-white/10" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {mode !== 'reset' && (
            <div className="mt-4 flex gap-1 rounded-lg border border-glassborder bg-navy-950/60 p-1">
              {(['signup', 'login'] as const).map(value => (
                <button
                  key={value}
                  type="button"
                  onClick={() => { setMode(value); setError(''); setNotice('') }}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition ${mode === value ? 'bg-maroon-700 text-white' : 'text-slate-300 hover:text-white'}`}
                >
                  {value === 'signup' ? 'Sign Up' : 'Log In'}
                </button>
              ))}
            </div>
          )}

          {mode !== 'reset' && (
            <>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {OAUTH_PROVIDERS.map(provider => {
                  const Mark = marks[provider.id]
                  const providerLoading = oauth === provider.id
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      onClick={() => { void startOAuth(provider.id) }}
                      disabled={busy}
                      title={provider.hint}
                      className="flex items-center justify-center gap-2 rounded-xl border border-glassborder bg-navy-900/60 px-3 py-2.5 text-xs font-semibold text-slate-100 transition hover:bg-white/5 disabled:opacity-50"
                    >
                      {providerLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mark />}
                      {providerLoading ? 'Redirecting…' : provider.label}
                    </button>
                  )
                })}
              </div>
              <div className="my-4 flex items-center gap-3 text-[10px] uppercase tracking-widest text-slate-500">
                <span className="h-px flex-1 bg-glassborder" /> or continue with email <span className="h-px flex-1 bg-glassborder" />
              </div>
              <PhoneSignIn
                onSignedIn={session => {
                  const meta = session.user.user_metadata
                  apiService.auth.signIn({
                    name: meta?.name ?? session.user.email?.split('@')[0] ?? 'Seller',
                    email: session.user.email ?? '',
                    role: 'seller',
                  })
                  finish('seller')
                }}
              />
            </>
          )}

          <form onSubmit={submit} className="space-y-3">
            {mode === 'signup' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-[10px] uppercase tracking-wide text-slate-500">
                    Your name
                    <input
                      value={name}
                      onChange={event => setName(event.target.value)}
                      placeholder="Alex Miller"
                      autoComplete="name"
                      className="mt-1 w-full rounded-lg border border-glassborder bg-navy-900/70 px-3 py-2.5 text-sm outline-none placeholder-slate-600"
                    />
                  </label>
                  <label className="text-[10px] uppercase tracking-wide text-slate-500">
                    Store / company
                    <input
                      value={company}
                      onChange={event => setCompany(event.target.value)}
                      placeholder="Northwind Goods"
                      autoComplete="organization"
                      className="mt-1 w-full rounded-lg border border-glassborder bg-navy-900/70 px-3 py-2.5 text-sm outline-none placeholder-slate-600"
                    />
                  </label>
                </div>
                <div>
                  <div className="mb-1.5 text-[10px] uppercase tracking-wide text-slate-500">I am a</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {roleOptions.map(option => {
                      const Icon = option.icon
                      const selected = role === option.id
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setRole(option.id)}
                          className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold transition
                            ${selected ? 'border-maroon-600/60 bg-maroon-700/20 text-white' : 'border-glassborder text-slate-400 hover:text-white'}`}
                        >
                          <Icon className="h-3.5 w-3.5" /> {option.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </>
            )}

            <label className="block text-[10px] uppercase tracking-wide text-slate-500">
              Email
              <div className="relative mt-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  autoComplete="email"
                  className="w-full rounded-lg border border-glassborder bg-navy-900/70 py-2.5 pl-9 pr-3 text-sm outline-none placeholder-slate-600"
                />
              </div>
            </label>

            {mode !== 'reset' && (
              <label className="block text-[10px] uppercase tracking-wide text-slate-500">
                Password
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                    placeholder="At least 6 characters"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-lg border border-glassborder bg-navy-900/70 py-2.5 pl-9 pr-10 text-sm outline-none placeholder-slate-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
            )}

            <div className="flex items-center justify-between">
              {mode === 'login' ? (
                <button type="button" onClick={() => { setMode('reset'); setError(''); setNotice(''); }} className="text-[11px] font-semibold text-slate-300 hover:text-white">
                  Forgot password?
                </button>
              ) : <span />}
              {mode === 'reset' && (
                <button type="button" onClick={() => { setMode('login'); setError(''); setNotice('') }} className="text-[11px] font-semibold text-slate-300 hover:text-white">
                  Back to log in
                </button>
              )}
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">{error}</div>
            )}
            {notice && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-300">{notice}</div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg maroon-btn py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {loading ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> {mode === 'reset' ? 'Sending reset link…' : 'Connecting to Firebase…'}</>
              ) : (
                <>
                  {mode === 'signup' ? 'Create free account' : mode === 'login' ? 'Log in' : 'Send reset link'}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            <p className="text-[10px] leading-relaxed text-slate-500">
              {mode === 'signup'
                ? 'By creating an account you agree to the Terms and Privacy Policy. Free plan: 1 store, 25 products, 10 orders a month.'
                : 'Secured by Firebase Auth. Your password is handled by Google Firebase — SafeDropship only stores a session token in this browser.'}
            </p>
          </form>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-slate-500">
            <ShieldCheck className="h-3 w-3 text-emerald-400" /> Encrypted in transit · Escrow-protected orders
          </div>
        </div>
      </div>
  )

  if (inline) {
    return <div className="flex w-full items-center justify-center">{panel}</div>
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onClick={onClose}>
      {panel}
    </div>
  )
}
