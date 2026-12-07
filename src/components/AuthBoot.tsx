import { useEffect, useState } from 'react'
import { Shield } from 'lucide-react'
import { authReady, completeRedirectSignIn } from '../data/authService'

function BootSplash({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-navy-900 text-white">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl maroon-btn animate-pulse">
        <Shield className="h-6 w-6 text-white" />
      </div>
      <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-slate-400">{label}</p>
    </div>
  )
}

/**
 * Firebase restores the persisted (localStorage) session asynchronously. Nothing
 * renders until that check settles, so a refresh on /dashboard can never bounce a
 * signed-in user back to the login modal — and a signed-out visitor is redirected
 * only after we know for certain there is no session.
 */
export default function AuthBoot({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    authReady()
      .catch(() => null)
      /* A provider redirect comes back here: finishing it before the first render
         means the returning visitor never flashes the login page. */
      .then(() => completeRedirectSignIn().catch(() => null))
      .finally(() => { if (!cancelled) setReady(true) })
    return () => { cancelled = true }
  }, [])

  if (!ready) return <BootSplash label="Restoring your session" />
  return <>{children}</>
}
