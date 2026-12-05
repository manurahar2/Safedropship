import { useState } from 'react'
import { Loader2, Lock, Mail, ShieldCheck, Sparkles, User, X } from 'lucide-react'
import { usePremium, type PremiumUser } from './context'
import { signInWithPassword, signUpWithPassword } from '../data/authService'
import TrustBadge from './TrustBadge'

/** Working Login / Register modals with Firebase and a one-click demo account. */
export default function AuthModals({ mode, onClose, onSignedIn }: {
  mode: 'login' | 'register'
  onClose: () => void
  onSignedIn: (user: PremiumUser) => void
}) {
  const { notify } = usePremium()
  const [tab, setTab] = useState<'login' | 'register'>(mode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const accountId = (value: string) => {
    let hash = 0
    for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0
    return `SD-${hash.toString(36).toUpperCase().padStart(8, '0').slice(0, 8)}`
  }

  const submit = async () => {
    setError('')
    if (!email.trim() || !password) { setError('Enter your email and password.'); return }
    if (tab === 'register' && !name.trim()) { setError('Enter your full name.'); return }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return }
    setBusy(true)
    try {
      const session = tab === 'login'
        ? await signInWithPassword(email.trim(), password)
        : await signUpWithPassword({ email: email.trim(), password, name: name.trim(), company: company.trim() || undefined, role: 'seller' })
      const displayName = session.user.user_metadata?.name || name.trim() || email.split('@')[0]
      onSignedIn({ name: displayName, email: email.trim(), id: accountId(email.trim()), role: 'seller' })
      notify(tab === 'login' ? `Welcome back, ${displayName}` : 'Account created · workspace ready')
      onClose()
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Authentication failed.'
      setError(/network|fetch|offline/i.test(message) ? 'Cannot reach the authentication server. Use the demo sign-in below to explore.' : message.replace(/^Firebase: /, ''))
    } finally {
      setBusy(false)
    }
  }

  const demo = () => {
    const demoUser: PremiumUser = { name: 'Demo Seller', email: 'demo@safedropship.com', id: 'SD-DEMO0001', role: 'seller' }
    onSignedIn(demoUser)
    notify('Signed in with the demo workspace')
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm" onClick={onClose}>
      <div className="sd-card w-full max-w-sm overflow-hidden" onClick={event => event.stopPropagation()}>
        <div className="sd-hero px-5 py-4 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-extrabold"><ShieldCheck className="h-4 w-4" /> Safe Dropship</div>
            <button onClick={onClose} className="rounded p-1 hover:bg-white/15" aria-label="Close auth dialog"><X className="h-4 w-4" /></button>
          </div>
          <p className="mt-1 text-[10px] text-white/70">Account-safe sourcing, blind fulfilment and zero account risk.</p>
        </div>

        <div className="p-4">
          <div className="mb-3">
            <TrustBadge tone="light" />
          </div>
          <div className="mb-3 flex rounded-lg bg-slate-100 p-0.5">
            {(['login', 'register'] as const).map(item => (
              <button key={item} onClick={() => { setTab(item); setError('') }} className={`flex-1 rounded-md py-1.5 text-[11px] font-bold capitalize ${tab === item ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>
                {item === 'login' ? 'Login' : 'Register'}
              </button>
            ))}
          </div>

          {tab === 'register' && (
            <>
              <label className="block"><span className="sd-label">Full name</span>
                <div className="mt-1 flex items-center gap-1.5 rounded-lg border border-slate-200 px-2">
                  <User className="h-3.5 w-3.5 text-slate-400" />
                  <input value={name} onChange={event => setName(event.target.value)} placeholder="Alex Morgan" className="w-full bg-transparent py-2 text-[12px] outline-none" />
                </div>
              </label>
              <label className="mt-2 block"><span className="sd-label">Company / brand (optional)</span>
                <input value={company} onChange={event => setCompany(event.target.value)} placeholder="Your store brand" className="sd-input mt-1" />
              </label>
            </>
          )}

          <label className="mt-2 block"><span className="sd-label">Email</span>
            <div className="mt-1 flex items-center gap-1.5 rounded-lg border border-slate-200 px-2">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              <input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@store.com" autoComplete="email" className="w-full bg-transparent py-2 text-[12px] outline-none" />
            </div>
          </label>
          <label className="mt-2 block"><span className="sd-label">Password</span>
            <div className="mt-1 flex items-center gap-1.5 rounded-lg border border-slate-200 px-2">
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 6 characters" autoComplete={tab === 'login' ? 'current-password' : 'new-password'} className="w-full bg-transparent py-2 text-[12px] outline-none" />
            </div>
          </label>

          {error && <div className="mt-2 rounded-lg bg-rose-50 px-2.5 py-2 text-[10px] text-rose-600">{error}</div>}

          <button onClick={() => void submit()} disabled={busy} className="sd-btn sd-btn-primary mt-3 w-full text-white" style={{ background: 'var(--sd-s)' }}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {tab === 'login' ? 'Login to workspace' : 'Create account'}
          </button>

          <div className="my-2 flex items-center gap-2 text-[9px] uppercase tracking-wide text-slate-400">
            <span className="h-px flex-1 bg-slate-200" /> or <span className="h-px flex-1 bg-slate-200" />
          </div>

          <button onClick={demo} className="sd-btn sd-btn-ghost w-full"><Sparkles className="h-4 w-4" /> Quick demo sign-in</button>
          <p className="mt-2 text-center text-[9px] leading-snug text-slate-400">Firebase-secured accounts. No card required. Safe Dropship never asks for supplier API keys.</p>
        </div>
      </div>
    </div>
  )
}
