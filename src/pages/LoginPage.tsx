import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield } from 'lucide-react'
import AuthModal from '../components/AuthModal'
import BackdropVideo from '../components/BackdropVideo'
import { AUTH_CHANGED_EVENT, readSession } from '../data/authService'

/**
 * The first screen of the site: until a session exists, the sign-in card is all
 * there is. A visitor who already holds a session never sees it — they go
 * straight to the dashboard, and signing in here lands there too.
 */
export default function LoginPage() {
  const navigate = useNavigate()
  const [signedIn, setSignedIn] = useState(() => Boolean(readSession()))

  useEffect(() => {
    const toDashboard = () => navigate('/dashboard', { replace: true })
    const sync = () => {
      const next = Boolean(readSession())
      setSignedIn(next)
      if (next) toDashboard()
    }
    window.addEventListener(AUTH_CHANGED_EVENT, sync)
    if (readSession()) toDashboard()
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, sync)
  }, [navigate])

  return (
    <div className="relative min-h-dvh text-white">
      <BackdropVideo tone="dark" variant="login" />
      {signedIn ? (
        <div className="min-h-dvh" aria-busy="true" />
      ) : (
        <div className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col justify-center gap-4 px-4 py-8">
          <div className="flex items-center justify-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl maroon-btn">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-extrabold">SafeDropship</span>
          </div>
          <AuthModal
            inline
            initialRole="seller"
            initialMode="signin"
            nextPath="/dashboard"
            onClose={() => { /* the login page is the gate — there is nothing behind it */ }}
          />
          <p className="text-center text-[11px] text-slate-400">
            Sign in to open the dashboard. Nothing in the workspace is reachable without an account.
          </p>
        </div>
      )}
    </div>
  )
}
