import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Shield, ShieldAlert } from 'lucide-react'
import { apiService, syncWorkspaceFromCloud, type Role } from '../data/apiService'
import { fetchUserProfile } from '../data/firebase'
import { getValidSession, signOutUser, type AuthSession } from '../data/authService'

/** Mirrors the Firebase session into the workspace store the dashboard reads. */
function syncWorkspaceAuth(session: AuthSession) {
  const current = apiService.getState().auth
  const email = session.user.email ?? ''
  if (current && current.email === email) return
  const meta = session.user.user_metadata
  apiService.auth.signIn({
    name: meta?.name ?? (email ? email.split('@')[0] : 'Seller'),
    email,
    role: (meta?.role as Role) ?? 'seller',
    company: meta?.company,
  })
}

function Splash({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-navy-900 text-white">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl maroon-btn animate-pulse">
        <Shield className="h-6 w-6 text-white" />
      </div>
      <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-slate-400">{label}</p>
    </div>
  )
}

/** Shown to an account whose `isBlocked` flag the owner has set. */
function Suspended({ email }: { email: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-navy-900 px-6 text-center text-white">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-red-500/40 bg-red-500/10">
        <ShieldAlert className="h-7 w-7 text-red-400" />
      </div>
      <h1 className="text-2xl font-extrabold">Account Suspended</h1>
      <p className="max-w-md text-sm text-slate-400">
        This account ({email || 'unknown'}) has been suspended and can no longer sign in or use the workspace.
        Contact support if you believe this is a mistake.
      </p>
      <a href="mailto:support@safedropship.com" className="rounded-lg maroon-btn px-4 py-2.5 text-xs font-bold text-white">
        Contact Support
      </a>
      <button
        onClick={() => { void signOutUser().then(() => { window.location.href = '/' }) }}
        className="text-[11px] text-slate-400 underline"
      >
        Sign out
      </button>
    </div>
  )
}

/**
 * Dashboard gate: only a real Firebase session gets through, blocked accounts get
 * the suspension screen, and the account's products/orders are restored from
 * Firestore before the workspace renders.
 */
export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const [status, setStatus] = useState<'checking' | 'ready' | 'denied' | 'blocked'>('checking')
  const [email, setEmail] = useState('')

  useEffect(() => {
    let cancelled = false
    const resolveSession = async () => {
      const session = await getValidSession()
      if (cancelled) return
      if (!session) {
        setStatus('denied')
        return
      }
      setEmail(session.user.email ?? '')
      const profile = await fetchUserProfile(session.user.id).catch(() => null)
      if (cancelled) return
      if (profile?.isBlocked === true) {
        setStatus('blocked')
        await signOutUser().catch(() => null)
        return
      }
      syncWorkspaceAuth(session)
      await syncWorkspaceFromCloud().catch(() => { /* the local snapshot still renders */ })
      if (!cancelled) setStatus('ready')
    }
    void resolveSession().catch(() => { if (!cancelled) setStatus('denied') })
    return () => { cancelled = true }
  }, [location.pathname])

  if (status === 'checking') return <Splash label="Securing your workspace" />
  if (status === 'blocked') return <Suspended email={email} />
  if (status === 'denied') {
    const target = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(target)}`} replace />
  }
  return <>{children}</>
}
