import { useEffect, useState } from 'react'
import { MessageSquare, Send, X, MapPin, Package, CheckCircle2 } from 'lucide-react'
import type { Product } from '../data/products'
import { useShipping } from './shippingContext'
import { countryOf } from '../data/marketplace'

export default function CourierChatDrawer({
  open,
  onClose,
  courier,
  product,
}: {
  open: boolean
  onClose: () => void
  courier: string
  product?: Product
}) {
  const { from, to } = useShipping()
  const [messages, setMessages] = useState<{ from: 'you' | 'courier'; text: string; at: string }[]>([])
  const [input, setInput] = useState('')
  const [attached, setAttached] = useState(true)

  const storageKey = `safedropship.chat.${courier}.${from}.${to}`
  useEffect(() => {
    if (!open) return
    let cancelled = false
    const load = async () => {
      try {
        const raw = window.localStorage.getItem(storageKey)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed) && parsed.length) {
            if (!cancelled) { setMessages(parsed); setInput('') }
            return
          }
        }
      } catch { /* ignore */ }
      if (cancelled) return
      setMessages([
        {
          from: 'courier',
          text: `Dispatch desk online. I can pick up from ${countryOf(from).name} hub and deliver to ${countryOf(to).name}. Send your SKU / product link and I will confirm pickup & rate.`,
          at: new Date().toLocaleTimeString(),
        },
      ])
      setInput('')
    }
    void load()
    return () => { cancelled = true }
  }, [open, from, to, courier, storageKey])

  useEffect(() => {
    if (!open || messages.length === 0) return
    try { window.localStorage.setItem(storageKey, JSON.stringify(messages)) } catch { /* ignore */ }
  }, [messages, open, storageKey])

  const send = () => {
    const text = input.trim()
    if (!text) return
    const now = new Date().toLocaleTimeString()
    setMessages(prev => [...prev, { from: 'you', text, at: now }])
    setInput('')
    window.setTimeout(() => {
      setMessages(prev => [
        ...prev,
        {
          from: 'courier',
          text: `Confirmed. Pickup scheduled from ${countryOf(from).name} prep warehouse → ${countryOf(to).name}. Rate verified for the attached SKU${product ? ` (${product.sku})` : ''}. Tracking will be issued on first scan. Blind-safe carton: yes.`,
          at: new Date().toLocaleTimeString(),
        },
      ])
    }, 700)
  }

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[75] flex justify-end">
      <div className="absolute inset-0 bg-navy-950/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md h-full bg-navy-900 border-l border-glassborder flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-glassborder">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-maroon-500" />
            <div>
              <div className="text-sm font-bold">{courier} · Dispatch Chat</div>
              <div className="text-[10px] text-slate-400">Direct courier desk · live</div>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-4 py-3 border-b border-glassborder space-y-2 text-[11px]">
          <div className="flex items-center gap-2 text-slate-300">
            <MapPin className="w-3.5 h-3.5 text-slate-500" /> Ship From: {countryOf(from).flag} {countryOf(from).name}
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <MapPin className="w-3.5 h-3.5 text-slate-500" /> Ship To: {countryOf(to).flag} {countryOf(to).name}
          </div>
          <label className="flex items-center gap-2 text-slate-300">
            <input type="checkbox" checked={attached} onChange={e => setAttached(e.target.checked)} className="accent-maroon-600" />
            <Package className="w-3.5 h-3.5" /> Attach product link / SKU{product ? ` (${product.sku})` : ''}
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.from === 'you' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-xl px-3 py-2 text-[12px] ${m.from === 'you' ? 'bg-maroon-700/30 border border-maroon-600/40' : 'bg-navy-800 border border-glassborder'}`}>
                <div className="text-slate-100">{m.text}</div>
                <div className="text-[9px] text-slate-500 mt-1">{m.from === 'you' ? 'You' : courier} · {m.at}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="px-4 py-3 border-t border-glassborder">
          <div className="flex items-center gap-2">
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') send() }}
              placeholder="Can you pick up this parcel from [Warehouse] and deliver to [Destination]?"
              className="flex-1 bg-navy-950/70 border border-glassborder rounded-lg px-3 py-2 text-sm outline-none placeholder-slate-500"
            />
            <button onClick={send} className="maroon-btn text-white p-2 rounded-lg">
              <Send className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-2 text-[10px] text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3 h-3" /> Pickup confirmation & rate verification included.
          </div>
        </div>
      </div>
    </div>
  )
}