import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { apiService, syncWorkspaceFromCloud, type Role } from '../data/apiService'
import { getValidSession, type AuthSession } from '../data/authService'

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

function Splash() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-navy-900 text-white">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl maroon-btn animate-pulse">
        <Shield className="h-6 w-6 text-white" />
      </div>
      <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-slate-400">Securing your workspace</p>
    </div>
  )
}

/**
 * Dashboard gate: only a real Firebase session gets through. The account's
 * products and orders are restored from Firestore before the workspace renders.
 */
export default function RequireAuth({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const [status, setStatus] = useState<'checking' | 'ready' | 'denied'>('checking')

  useEffect(() => {
    let cancelled = false
    const resolveSession = async () => {
      const session = await getValidSession()
      if (cancelled) return
      if (!session) {
        setStatus('denied')
        return
      }
      syncWorkspaceAuth(session)
      await syncWorkspaceFromCloud().catch(() => { /* the local snapshot still renders */ })
      if (!cancelled) setStatus('ready')
    }
    void resolveSession().catch(() => { if (!cancelled) setStatus('denied') })
    return () => { cancelled = true }
  }, [location.pathname])

  if (status === 'checking') return <Splash />
  if (status === 'denied') {
    const target = `${location.pathname}${location.search}`
    return <Navigate to={`/?next=${encodeURIComponent(target)}`} replace />
  }
  return <>{children}</>
}
