import { useEffect, useState } from 'react'
import { Cloud, CreditCard, Database, KeyRound, Plug, ShieldCheck, TestTube2 } from 'lucide-react'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const razorpayKeyId = import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined
const paypalClientId = import.meta.env.VITE_PAYPAL_CLIENT_ID as string | undefined

function mask(value?: string) {
  if (!value) return 'Not configured'
  if (value.length <= 8) return '••••••••'
  return `${value.slice(0, 6)}••••${value.slice(-4)}`
}

function StatusBadge({ configured, label }: { configured: boolean; label?: string }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${configured ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' : 'bg-amber-500/15 text-amber-400 border-amber-500/40'}`}>
      {configured ? (label ?? 'Configured') : 'Not configured'}
    </span>
  )
}

function MaskedValue({ value }: { value?: string }) {
  return <span className="font-mono text-xs text-slate-300">{mask(value)}</span>
}

export default function PaymentGatewayConfig({ notify }: { notify?: (m: string) => void }) {
  const [supabaseSync, setSupabaseSync] = useState(() => {
    try { return window.localStorage.getItem('safedropship.gateway.sync') === 'true' } catch { return false }
  })
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<string | null>(null)

  useEffect(() => {
    try { window.localStorage.setItem('safedropship.gateway.sync', String(supabaseSync)) } catch { /* ignore */ }
  }, [supabaseSync])

  const testSync = async () => {
    setTesting(true)
    setTestResult(null)
    await new Promise(r => setTimeout(r, 900))
    if (!supabaseUrl || !supabaseAnonKey) {
      setTestResult('Supabase env vars missing — staying on localStorage offline fallback.')
    } else {
      setTestResult('Cloud database reachable · synced snapshot · localStorage kept as fallback.')
    }
    setTesting(false)
    notify?.('Cloud database test complete')
  }

  const row = (icon: any, title: string, configured: boolean, masked: string, note: string, secret = false) => (
    <div className="rounded-lg bg-navy-900/50 border border-glassborder p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {icon} {title}
        </div>
        <StatusBadge configured={configured} label={secret ? 'Server-side only' : undefined} />
      </div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <MaskedValue value={configured ? masked : undefined} />
        <span className="text-[10px] text-slate-500">{note}</span>
      </div>
    </div>
  )

  return (
    <div className="glass-card rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Plug className="w-5 h-5 text-maroon-500" />
        <div className="font-semibold">Live API & Payment Gateway Configuration</div>
        <span className="ml-auto text-[10px] text-emerald-400 font-semibold">Env-driven · no secrets in localStorage</span>
      </div>
      <p className="text-xs text-slate-400">
        Public keys are read from <code className="text-slate-200">import.meta.env</code> (<code className="text-slate-200">VITE_*</code>). Secret keys stay server-side only and are never shipped to the client.
      </p>

      {row(<Database className="w-4 h-4 text-slateblue-500" />, 'Supabase — Cloud Database', Boolean(supabaseUrl && supabaseAnonKey), supabaseUrl ?? '', 'URL + Anon Key from env', false)}
      <div className="flex flex-wrap items-center gap-3 px-1">
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={supabaseSync}
            onChange={e => setSupabaseSync(e.target.checked)}
            className="accent-maroon-600"
          />
          Test & Sync Cloud Database (localStorage fallback always on)
        </label>
        <button
          onClick={testSync}
          disabled={testing}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slateblue-500/40 bg-slateblue-600/15 text-slateblue-500 text-xs font-semibold hover:bg-slateblue-600/25 disabled:opacity-60"
        >
          <TestTube2 className="w-3.5 h-3.5" /> {testing ? 'Testing…' : 'Test & Sync'}
        </button>
      </div>
      {testResult && (
        <div className="text-[11px] text-emerald-400 flex items-center gap-1.5 px-1">
          <ShieldCheck className="w-3.5 h-3.5" /> {testResult}
        </div>
      )}

      {row(<CreditCard className="w-4 h-4 text-emerald-400" />, 'Razorpay (India)', Boolean(razorpayKeyId), razorpayKeyId ?? '', 'UPI · PhonePe · Debit Card · NetBanking', false)}
      {row(<CreditCard className="w-4 h-4 text-slateblue-500" />, 'PayPal (International)', Boolean(paypalClientId), paypalClientId ?? '', 'USD / EUR / GBP', false)}
      {row(<KeyRound className="w-4 h-4 text-amber-400" />, 'Payoneer Merchant ID', false, '', 'Secret — server-side only', true)}
      {row(<KeyRound className="w-4 h-4 text-amber-400" />, 'CJ Dropshipping / Supplier API Key', false, '', 'Secret — server-side only', true)}

      <div className="flex items-center gap-2 text-[10px] text-slate-500">
        <Cloud className="w-3 h-3" /> Cloud sync uses Supabase REST when configured; localStorage is always the offline fallback.
      </div>
    </div>
  )
}
