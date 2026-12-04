import { useRef, useState } from 'react'
import { Loader2, Phone, ShieldCheck } from 'lucide-react'
import { signInWithPhoneOtp, confirmPhoneOtp, type AuthSession } from '../data/authService'

/**
 * Phone OTP sign-in. Firebase sends the SMS after an invisible reCAPTCHA check and
 * the six-digit code completes the session; the profile is created on first login.
 */
export default function PhoneSignIn({ onSignedIn }: { onSignedIn: (session: AuthSession) => void }) {
  const verifierRef = useRef<HTMLDivElement>(null)
  const [phone, setPhone] = useState('+1')
  const [code, setCode] = useState('')
  const [stage, setStage] = useState<'phone' | 'code'>('phone')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const sendCode = async () => {
    setError('')
    if (!/^\+[1-9]\d{7,14}$/.test(phone.replace(/[\s-]/g, ''))) {
      setError('Use international format, e.g. +14155550123.')
      return
    }
    if (!verifierRef.current) return
    setLoading(true)
    try {
      await signInWithPhoneOtp(phone.replace(/[\s-]/g, ''), verifierRef.current)
      setStage('code')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the verification code.')
    } finally {
      setLoading(false)
    }
  }

  const verify = async () => {
    setError('')
    if (code.trim().length < 4) {
      setError('Enter the code from the SMS.')
      return
    }
    setLoading(true)
    try {
      onSignedIn(await confirmPhoneOtp(code.trim()))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That code did not match.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-glassborder bg-navy-900/60 p-3">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-slate-200">
        <Phone className="h-3.5 w-3.5 text-maroon-500" /> Phone OTP sign-in
      </div>
      {stage === 'phone' ? (
        <div className="flex gap-2">
          <input
            value={phone}
            onChange={event => setPhone(event.target.value)}
            placeholder="+1 415 555 0123"
            inputMode="tel"
            autoComplete="tel"
            className="flex-1 rounded-lg border border-glassborder bg-navy-950/70 px-3 py-2 text-sm outline-none placeholder-slate-600"
          />
          <button
            type="button"
            onClick={() => { void sendCode() }}
            disabled={loading}
            className="rounded-lg maroon-btn px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Send code'}
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            value={code}
            onChange={event => setCode(event.target.value)}
            placeholder="123456"
            inputMode="numeric"
            autoComplete="one-time-code"
            className="flex-1 rounded-lg border border-glassborder bg-navy-950/70 px-3 py-2 text-sm outline-none placeholder-slate-600"
          />
          <button
            type="button"
            onClick={() => { void verify() }}
            disabled={loading}
            className="rounded-lg maroon-btn px-3 py-2 text-xs font-semibold text-white disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Verify'}
          </button>
        </div>
      )}
      {error && <div className="mt-2 text-[10.5px] text-red-300">{error}</div>}
      <div className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500">
        <ShieldCheck className="h-3 w-3 text-emerald-400" /> Code sent by Firebase · your number is stored on your profile
      </div>
      <div ref={verifierRef} id="phone-recaptcha" />
    </div>
  )
}
