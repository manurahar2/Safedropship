import { useState } from 'react'
import {
  Warehouse, ShieldCheck, Package, CheckCircle2, AlertTriangle, Search,
  Truck, Lock, Clock, ArrowRight, Globe,
} from 'lucide-react'
import { apiService, type InboundParcel } from '../data/apiService'
import { useStore } from '../data/useStore'

function Head({ title, sub, right }: { title: string; sub: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-slate-400 mt-1 max-w-2xl">{sub}</p>
      </div>
      {right}
    </div>
  )
}

const timeAgo = (iso: string | null) => {
  if (!iso) return '—'
  const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.round(hours / 24)} d ago`
}

export default function PrepWorkspace({ section, notify }: { section: string; notify: (message: string) => void }) {
  if (section === 'prep-repack') return <Repack notify={notify} />
  if (section === 'prep-outbound') return <Outbound />
  return <ScanStation notify={notify} />
}

function ScanStation({ notify }: { notify: (message: string) => void }) {
  const { inbound } = useStore()
  const [code, setCode] = useState('')
  const [result, setResult] = useState<{ text: string; ok: boolean } | null>(null)

  const scan = () => {
    if (!code.trim()) {
      notify('Scan or type a supplier parcel barcode first')
      return
    }
    const outcome = apiService.inbound.scan(code)
    if (outcome === 'received') {
      setResult({ text: `${code.trim().toUpperCase()} received · queued for re-packaging`, ok: true })
      notify('Parcel received at the hub · re-packaging queued')
    } else if (outcome === 'already') {
      setResult({ text: `${code.trim().toUpperCase()} was already received at this station`, ok: false })
      notify('That parcel is already received')
    } else {
      setResult({ text: `No parcel found for ${code.trim().toUpperCase()} — check the supplier label`, ok: false })
      notify('Unknown barcode — no matching supplier parcel')
    }
    setCode('')
  }

  const pending = inbound.filter(parcel => !parcel.receivedAt)
  const received = inbound.filter(parcel => parcel.receivedAt && !parcel.dispatchedAt)
  const dispatched = inbound.filter(parcel => parcel.dispatchedAt)

  return (
    <div className="space-y-5">
      <Head title="Prep Warehouse 3PL Portal" sub="Receive non-blind supplier parcels, remove invoices and branding, then dispatch blind-safe to the buyer or an Amazon FBA center." />

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: 'Parcels in transit', value: String(pending.length), note: 'Supplier labels expected today', icon: Truck, tone: 'text-slateblue-500' },
          { label: 'Awaiting re-pack', value: String(received.length), note: 'Received, not blind-safe yet', icon: Package, tone: 'text-amber-400' },
          { label: 'Dispatched', value: String(dispatched.length), note: 'Blind-safe labels generated', icon: ShieldCheck, tone: 'text-emerald-400' },
          { label: 'Repack SLA', value: '<24h', note: 'Inbound scan to outbound label', icon: Clock, tone: 'text-emerald-400' },
        ].map(stat => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="glass-card rounded-xl p-5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] uppercase tracking-wide text-slate-400">{stat.label}</div>
                <Icon className={`w-4 h-4 ${stat.tone}`} />
              </div>
              <div className="text-2xl font-extrabold mt-2">{stat.value}</div>
              <div className={`text-xs mt-1.5 ${stat.tone}`}>{stat.note}</div>
            </div>
          )
        })}
      </div>

      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 glass-card rounded-xl p-5">
          <div className="font-semibold flex items-center gap-2 mb-1"><Search className="w-4 h-4 text-maroon-500" /> Barcode / tracking inbound scan station</div>
          <div className="text-xs text-slate-400 mb-4">Scan the supplier label on arrival. Non-blind cartons are quarantined until re-packaging clears.</div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 flex items-center gap-2 px-3 py-3 rounded-lg bg-navy-950/80 border border-glassborder focus-within:border-maroon-600/60 transition">
              <Package className="w-4 h-4 text-slate-400" />
              <input
                value={code}
                onChange={e => setCode(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') scan() }}
                placeholder="Scan barcode or type parcel ID (SDX-…) "
                className="flex-1 bg-transparent text-sm outline-none placeholder-slate-600 font-mono"
              />
            </div>
            <button onClick={scan} className="maroon-btn text-white text-sm font-semibold px-5 py-3 rounded-lg flex items-center justify-center gap-2">
              Scan parcel <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[10px] uppercase tracking-wide text-slate-500">Simulate scanner</span>
            {pending.slice(0, 3).map(parcel => (
              <button key={parcel.id} onClick={() => { setCode(parcel.barcode); setResult(null) }} className="px-2.5 py-1 rounded-lg bg-navy-800 border border-glassborder text-[10px] font-mono text-slate-300 hover:border-maroon-600/50">
                {parcel.barcode}
              </button>
            ))}
            {pending.length === 0 && <span className="text-[10px] text-slate-500">No parcels in transit.</span>}
          </div>

          {result && (
            <div className={`mt-3 flex items-start gap-2 px-3 py-2.5 rounded-lg border text-[11px] font-semibold ${result.ok ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400' : 'bg-amber-500/10 border-amber-500/40 text-amber-300'}`}>
              {result.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
              {result.text}
            </div>
          )}

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm min-w-[600px]">
              <thead>
                <tr className="text-left text-slate-400 bg-navy-900/40">
                  <th className="p-3">Parcel</th><th className="p-3">Supplier</th><th className="p-3">Order</th>
                  <th className="p-3">Units</th><th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {inbound.map(parcel => (
                  <tr key={parcel.id} className="border-t border-glassborder">
                    <td className="p-3 font-mono text-xs">{parcel.barcode}<div className="text-[10px] text-slate-500 font-sans">{parcel.product}</div></td>
                    <td className="p-3 text-xs">{parcel.supplier}</td>
                    <td className="p-3 text-xs">{parcel.orderId}</td>
                    <td className="p-3 text-xs">{parcel.units}</td>
                    <td className="p-3">
                      {parcel.dispatchedAt
                        ? <span className="text-[10px] font-bold text-emerald-400">Dispatched · {parcel.label}</span>
                        : parcel.receivedAt
                          ? <span className="text-[10px] font-bold text-amber-400">Received {timeAgo(parcel.receivedAt)}</span>
                          : <span className="text-[10px] text-slate-500">In transit</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-card rounded-xl p-5">
          <div className="font-semibold flex items-center gap-2 mb-3"><Lock className="w-4 h-4 text-emerald-400" /> Blind-safe handling rule</div>
          <ol className="space-y-2 text-xs text-slate-300">
            {[
              'Scan the parcel against the supplier manifest.',
              'Open only in the repack bay — never forward a sealed supplier carton.',
              'Remove invoice, price sheet, promo inserts and QR codes.',
              'Over-box or replace branded packaging with the neutral mailer.',
              'Generate the blind-safe label before handover to the carrier.',
            ].map((step, index) => (
              <li key={step} className="flex gap-2">
                <span className="w-5 h-5 rounded-full bg-maroon-700/25 border border-maroon-600/40 text-[10px] font-bold flex items-center justify-center shrink-0">{index + 1}</span>
                <span className="leading-snug">{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-4 text-[10px] text-slate-500 leading-relaxed">
            A parcel that leaves with a supplier invoice can suspend the seller's Amazon or eBay account. The checklist below is the audit trail.
          </div>
        </div>
      </div>
    </div>
  )
}

function Repack({ notify }: { notify: (message: string) => void }) {
  const { inbound } = useStore()
  const queue = inbound.filter(parcel => parcel.receivedAt && !parcel.dispatchedAt)

  const checklist: { key: keyof InboundParcel['checks']; label: string; detail: string }[] = [
    { key: 'invoice', label: 'Invoice & price sheet removed', detail: 'No costing, no factory contact details, no bank slip.' },
    { key: 'branding', label: 'Supplier branding removed', detail: 'Logo, promo card and branded carton replaced with a neutral mailer.' },
    { key: 'repacked', label: 'Re-packaged blind-safe', detail: 'Product bagged, sealed and photographed for the seller record.' },
  ]

  return (
    <div className="space-y-5">
      <Head title="Re-Packaging & Invoice Removal" sub="Every parcel must clear three checks before a blind-safe label can be generated." />

      <div className="grid lg:grid-cols-2 gap-4">
        {queue.map(parcel => {
          const ready = parcel.checks.invoice && parcel.checks.branding && parcel.checks.repacked
          return (
            <div key={parcel.id} className="glass-card rounded-xl p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">{parcel.product}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{parcel.orderId} · {parcel.units} unit{parcel.units > 1 ? 's' : ''} · {parcel.supplier}</div>
                  <div className="text-[10px] font-mono text-slate-500 mt-1">{parcel.barcode} · received {timeAgo(parcel.receivedAt)}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${ready ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' : 'bg-amber-500/15 text-amber-400 border-amber-500/40'}`}>
                  {ready ? 'Blind-safe' : 'Quarantined'}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {checklist.map(item => (
                  <label key={item.key} className={`flex gap-2.5 p-3 rounded-lg border cursor-pointer transition ${parcel.checks[item.key] ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-navy-900/50 border-glassborder hover:border-slate-500/50'}`}>
                    <input
                      type="checkbox"
                      checked={parcel.checks[item.key]}
                      onChange={e => apiService.inbound.setCheck(parcel.id, item.key, e.target.checked)}
                      className="mt-0.5 accent-emerald-500"
                    />
                    <div>
                      <div className="text-xs font-semibold">{item.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{item.detail}</div>
                    </div>
                  </label>
                ))}
              </div>

              {parcel.label ? (
                <div className="mt-3 rounded-xl bg-white text-navy-900 p-3">
                  <div className="text-[9px] font-bold uppercase tracking-wide">SafeDropship Prep · blind-safe label</div>
                  <div className="my-2 h-10 bg-[repeating-linear-gradient(90deg,#0B132B_0_2px,#fff_2px_4px)]" />
                  <div className="font-mono text-sm font-bold">{parcel.label}</div>
                  <div className="text-[9px] mt-1">Order {parcel.orderId} · destination chosen at dispatch</div>
                </div>
              ) : (
                <button
                  disabled={!ready}
                  onClick={() => {
                    const label = apiService.inbound.label(parcel.id)
                    notify(label ? `Blind-safe label ${label} generated` : 'Could not generate a label')
                  }}
                  className="mt-3 w-full py-2.5 rounded-lg maroon-btn text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {ready ? 'Generate blind-safe tracking label' : 'Clear all three checks to generate a label'}
                </button>
              )}

              {parcel.label && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => { apiService.inbound.dispatch(parcel.id, 'customer'); notify(`${parcel.orderId} dispatched blind-safe to the end customer`) }}
                    className="py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/15 transition"
                  >
                    Dispatch to buyer
                  </button>
                  <button
                    onClick={() => { apiService.inbound.dispatch(parcel.id, 'fba'); notify(`${parcel.orderId} dispatched to the Amazon FBA center`) }}
                    className="py-2 rounded-lg border border-slateblue-500/40 bg-slateblue-600/15 text-slate-200 text-[11px] font-semibold hover:bg-slateblue-600/25 transition"
                  >
                    Dispatch to Amazon FBA
                  </button>
                </div>
              )}
            </div>
          )
        })}
        {queue.length === 0 && (
          <div className="glass-card rounded-xl p-6 text-sm text-slate-400 lg:col-span-2">
            No parcels are waiting for re-packaging. Scan a supplier carton in the inbound station first.
          </div>
        )}
      </div>
    </div>
  )
}

function Outbound() {
  const { inbound } = useStore()
  const dispatched = inbound.filter(parcel => parcel.dispatchedAt)

  return (
    <div className="space-y-5">
      <Head title="Blind Labels & Dispatch" sub="Outbound register: every blind-safe label, its destination and the seller order it closed." />

      <div className="glass-card rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="text-left text-slate-400 bg-navy-900/40">
              <th className="p-4">Blind Label</th><th className="p-4">Order</th><th className="p-4">Product</th>
              <th className="p-4">Destination</th><th className="p-4">Dispatched</th><th className="p-4">Carrier</th>
            </tr>
          </thead>
          <tbody>
            {dispatched.map(parcel => (
              <tr key={parcel.id} className="border-t border-glassborder">
                <td className="p-4 font-mono text-xs">{parcel.label}</td>
                <td className="p-4 text-xs">{parcel.orderId}</td>
                <td className="p-4 text-xs max-w-[220px]">{parcel.product}</td>
                <td className="p-4">
                  <span className={`flex items-center gap-1 w-fit px-2 py-0.5 rounded-full border text-[10px] font-bold ${parcel.destination === 'fba' ? 'bg-slateblue-600/20 text-slate-200 border-slateblue-500/40' : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'}`}>
                    {parcel.destination === 'fba' ? <Warehouse className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                    {parcel.destination === 'fba' ? 'Amazon FBA center' : 'End customer'}
                  </span>
                </td>
                <td className="p-4 text-xs">{timeAgo(parcel.dispatchedAt)}</td>
                <td className="p-4 text-xs flex items-center gap-1"><Truck className="w-3.5 h-3.5 text-slate-400" /> Carrier scan live</td>
              </tr>
            ))}
            {dispatched.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-xs text-slate-400">Nothing dispatched yet. Clear a re-pack checklist to generate the first label.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {[
          { t: 'Invoice removal', d: 'Every outbound parcel is audited for supplier costing documents.', i: Lock },
          { t: 'Neutral packaging', d: 'Branded cartons are replaced before the carrier scan.', i: Package },
          { t: 'Marketplace safe', d: 'Labels carry no supplier identity, so Amazon and eBay listings stay safe.', i: ShieldCheck },
        ].map(card => {
          const Icon = card.i
          return (
            <div key={card.t} className="glass-card rounded-xl p-4">
              <Icon className="w-5 h-5 text-emerald-400 mb-2" />
              <div className="text-sm font-semibold">{card.t}</div>
              <div className="text-xs text-slate-400 mt-0.5">{card.d}</div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
