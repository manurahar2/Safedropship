import { useState } from 'react'
import {
  ShieldCheck, X, Lock, CheckCircle2, Clock, Truck, RefreshCw, Globe, AlertTriangle, ArrowRight,
} from 'lucide-react'
import { apiService, supplierLangLabel, type Order } from '../data/apiService'
import { langNative } from '../data/products'
import { useStore } from '../data/useStore'

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })

export function LockChip({ order, onOpen }: { order: Order; onOpen?: () => void }) {
  if (order.supplierLang === 'en') {
    return (
      <span className="flex items-center gap-1 w-fit text-[10px] text-slate-400">
        <Globe className="w-3 h-3" /> English supplier · not required
      </span>
    )
  }
  const lock = order.lock
  if (!lock) {
    return (
      <button onClick={onOpen} className="px-2 py-1 rounded-lg border border-amber-500/40 bg-amber-500/10 text-[10px] font-bold text-amber-300 hover:bg-amber-500/15">
        Send dual-language lock
      </button>
    )
  }
  return (
    <button
      onClick={onOpen}
      className={`flex items-center gap-1 w-fit px-2 py-0.5 rounded-full border text-[10px] font-bold transition ${lock.confirmedAt
        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/15'
        : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/15'}`}
    >
      {lock.confirmedAt ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
      {langNative[lock.lang]} + EN · {lock.confirmedAt ? 'Confirmed' : 'Sent'}
    </button>
  )
}

export default function ComplianceDrawer({
  order, onClose, notify,
}: {
  order: Order
  onClose: () => void
  notify: (message: string) => void
}) {
  const { orders } = useStore()
  const live = orders.find(item => item.id === order.id) ?? order
  const [sending, setSending] = useState(false)
  const lock = live.lock

  const send = () => {
    if (live.supplierLang === 'en' || sending) return
    setSending(true)
    apiService.orders.sendBlindLock(live.id)
    window.setTimeout(() => {
      apiService.orders.confirmBlindLock(live.id)
      setSending(false)
      notify('Dual-Language Blind Lock Sent & Confirmed in native language + English')
    }, 1400)
  }

  return (
    <div className="fixed inset-0 z-[75] flex justify-end bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <aside
        className="w-full max-w-lg h-full overflow-y-auto bg-navy-900 border-l border-glassborder"
        onClick={event => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-navy-900/95 backdrop-blur border-b border-glassborder">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500">Order detail</div>
            <div className="text-lg font-bold">{live.id}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded hover:bg-white/10" aria-label="Close order detail">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              ['Store', live.store],
              ['Customer', live.customer],
              ['Product', live.product],
              ['Qty', String(live.qty)],
              ['Order value', `$${live.total.toFixed(2)}`],
              ['Tracking', live.tracking],
            ].map(([label, value]) => (
              <div key={label} className="bg-navy-900/60 border border-glassborder rounded-lg p-2.5">
                <div className="text-[9px] uppercase tracking-wide text-slate-500">{label}</div>
                <div className="text-[11px] font-semibold mt-0.5 leading-snug">{value}</div>
              </div>
            ))}
          </div>

          <div className="bg-navy-900/60 border border-glassborder rounded-lg p-3">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Truck className="w-4 h-4 text-maroon-500" /> {live.supplier}
            </div>
            <div className="text-[10px] text-slate-400 mt-1">
              Supplier language: {supplierLangLabel[live.supplierLang]} · blind-shipment lock applies to every parcel
            </div>
          </div>

          {/* Live status */}
          {live.supplierLang === 'en' ? (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-slate-500/10 border border-slate-500/30 text-[11px] text-slate-300">
              <Globe className="w-4 h-4 shrink-0" />
              English-speaking supplier — the English compliance block alone is sent with this order.
            </div>
          ) : lock?.confirmedAt ? (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Dual-Language Blind Lock Sent & Confirmed in {supplierLangLabel[lock.lang]} + English
            </div>
          ) : lock ? (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/40 text-[11px] font-semibold text-amber-300">
              <Clock className="w-4 h-4 shrink-0" />
              Dual-Language Blind Lock sent · awaiting supplier confirmation in {supplierLangLabel[lock.lang]} + English
            </div>
          ) : (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/40 text-[11px] font-semibold text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              No compliance lock on this order yet — send it before the supplier packs.
            </div>
          )}

          {/* Thread */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-[10px] uppercase tracking-widest text-slate-500">Supplier chat & order log</div>
              {lock && <div className="text-[10px] text-slate-500">{lock.thread.length} messages</div>}
            </div>
            <div className="space-y-2.5">
              {(lock?.thread ?? []).map((message, index) => (
                <div
                  key={`${message.at}-${index}`}
                  className={`p-3 rounded-xl border ${message.author === 'SafeDropship'
                    ? 'bg-maroon-700/10 border-maroon-600/30'
                    : 'bg-emerald-500/10 border-emerald-500/30'}`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                    <span className="font-bold text-slate-200">{message.author === 'SafeDropship' ? 'SafeDropship' : 'Supplier'}</span>
                    <span className="px-1.5 py-0.5 rounded bg-navy-950/60 border border-glassborder uppercase tracking-wide">
                      {message.lang === 'en' ? 'English' : langNative[message.lang as 'zh' | 'ko' | 'ja']}
                    </span>
                    <span className="ml-auto">{timeLabel(message.at)}</span>
                  </div>
                  <p
                    className={`mt-1.5 text-xs leading-relaxed ${message.lang === 'en' ? 'text-slate-200' : 'text-slate-100'}`}
                    lang={message.lang}
                  >
                    {message.text}
                  </p>
                </div>
              ))}
              {!lock && live.supplierLang !== 'en' && (
                <div className="text-[11px] text-slate-500 p-3 rounded-lg border border-dashed border-glassborder">
                  The bilingual compliance message is generated the moment this order is confirmed with the supplier.
                </div>
              )}
            </div>
          </div>

          {live.supplierLang !== 'en' && (
            <button
              onClick={send}
              disabled={sending}
              className="w-full py-2.5 rounded-lg maroon-btn text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {sending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              {sending ? 'Sending bilingual lock…' : lock ? 'Resend dual-language blind lock' : 'Send dual-language blind lock'}
            </button>
          )}

          <div className="flex items-start gap-2 text-[10px] text-slate-500 leading-relaxed">
            <ArrowRight className="w-3 h-3 mt-0.5 shrink-0" />
            The native block is sent in {live.supplierLang === 'en' ? 'English' : langNative[live.supplierLang]} for the factory team, with the English block mirrored into the order log for your audit trail.
          </div>
        </div>
      </aside>
    </div>
  )
}
