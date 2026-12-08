import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, KeyRound, Loader2, Shield } from 'lucide-react'
import { getValidSession, resetPasswordWithCode, updatePassword, verifyResetCode } from '../data/authService'

type Status = 'checking' | 'ready' | 'invalid' | 'done'

/**
 * Firebase password recovery. The email link lands here with a one-time
 * `oobCode`; a signed-in user can also change their password from this page.
 */
export default function ResetPassword() {
  const [status, setStatus] = useState<Status>('checking')
  const [mode, setMode] = useState<'code' | 'session'>('code')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    const resolve = async () => {
      const params = new URLSearchParams(window.location.search)
      const oobCode = params.get('oobCode') ?? params.get('oob_code')
      if (oobCode) {
        await verifyResetCode(oobCode)
        if (cancelled) return
        setCode(oobCode)
        setMode('code')
        setStatus('ready')
        try {
          window.history.replaceState(null, '', '/reset-password')
        } catch {
          /* ignore */
        }
        return
      }
      const session = await getValidSession()
      if (cancelled) return
      setMode('session')
      setStatus(session ? 'ready' : 'invalid')
    }
    void resolve().catch(() => { if (!cancelled) setStatus('invalid') })
    return () => { cancelled = true }
  }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (password.length < 6) {
      setError('Use at least 6 characters for your password.')
      return
    }
    if (password !== confirm) {
      setError('Both passwords must match.')
      return
    }
    setSaving(true)
    try {
      if (mode === 'code') await resetPasswordWithCode(code, password)
      else await updatePassword(password)
      setStatus('done')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update your password. Try the reset link again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-900 px-4 text-white">
      <div className="glass-card w-full max-w-md rounded-2xl p-7">
        <div className="flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl maroon-btn">
            <Shield className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-maroon-500">SafeDropship</div>
            <div className="text-sm font-semibold">Account recovery</div>
          </div>
        </div>

        {status === 'checking' && (
          <div className="mt-8 flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Verifying your reset link…
          </div>
        )}

        {status === 'invalid' && (
          <div className="mt-6 space-y-4">
            <p className="text-sm text-slate-300">
              This reset link is invalid or has expired. Request a fresh email from the login screen.
            </p>
            <Link to="/login" className="block rounded-lg maroon-btn px-4 py-2.5 text-center text-sm font-semibold text-white">
              Back to sign in
            </Link>
          </div>
        )}

        {status === 'ready' && (
          <form onSubmit={submit} className="mt-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="h-4 w-4 text-emerald-400" /> Set a new password
            </div>
            <label className="block text-[10px] uppercase tracking-wide text-slate-500">
              New password
              <input
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                className="mt-1 w-full rounded-lg border border-glassborder bg-navy-900/70 px-3 py-2.5 text-sm outline-none placeholder-slate-600"
              />
            </label>
            <label className="block text-[10px] uppercase tracking-wide text-slate-500">
              Confirm password
              <input
                type="password"
                value={confirm}
                onChange={event => setConfirm(event.target.value)}
                placeholder="••••••••"
                autoComplete="new-password"
                className="mt-1 w-full rounded-lg border border-glassborder bg-navy-900/70 px-3 py-2.5 text-sm outline-none placeholder-slate-600"
              />
            </label>
            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">{error}</div>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg maroon-btn py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Updating…' : 'Update password'}
            </button>
          </form>
        )}

        {status === 'done' && (
          <div className="mt-6 space-y-4">
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> Password updated.
              {mode === 'code' ? ' Log in with your new password.' : ' You can keep using this session.'}
            </div>
            <Link to={mode === 'code' ? '/login' : '/dashboard'} className="block rounded-lg maroon-btn px-4 py-2.5 text-center text-sm font-semibold text-white">
              {mode === 'code' ? 'Back to sign in' : 'Open the dashboard'}
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
