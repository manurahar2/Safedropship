import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Sparkles, X } from 'lucide-react'
import { usePremium } from './context'

type Message = { id: string; from: 'ai' | 'user'; text: string }

const STARTERS = [
  'Find a high-margin product for the US market',
  'How does blind shipping work?',
  'Calculate my landed cost for 500 units',
  'Which supplier should I install first?',
]

function answer(question: string): string {
  const text = question.toLowerCase()
  if (text.includes('margin') || text.includes('product') || text.includes('winner')) {
    return 'Open the Trending feed, set Market to USA and Sort By Highest Profit Margin. A healthy pick clears 200%+ markup with a 4–9 day delivery window. Import it to a store, then confirm supplier stock is above 5 units so the zero-cancellation buffer never pauses it.'
  }
  if (text.includes('blind') || text.includes('packag') || text.includes('invoice')) {
    return 'Every order is blind-locked: the prep hub removes invoices, price tags and promo inserts and ships in a neutral carton. Suppliers receive a dual-language compliance instruction, and tracking cannot sync to a marketplace until a live carrier scan is verified.'
  }
  if (text.includes('shipping') || text.includes('landed') || text.includes('cost')) {
    return 'Use Shipping Calculation in the sidebar: enter destination, weight and carton dimensions and it returns chargeable weight, carrier options and per-unit cost. Add the supplier unit cost to get landed cost, then price for at least a 3× markup.'
  }
  if (text.includes('supplier') || text.includes('install') || text.includes('aliexpress') || text.includes('1688')) {
    return 'Install AliExpress or 1688 first — they cover the widest product range. Click Install App in the sidebar, choose the marketplace, then authorize on the supplier’s own page. Installed apps appear in your sidebar instantly, and you never enter an API key.'
  }
  if (text.includes('store') || text.includes('amazon') || text.includes('shopify')) {
    return 'Connect a store from Stores, then import any trending product to Amazon, Shopify or eBay from its product card. Orders sync back automatically and stay blind-locked through fulfilment.'
  }
  if (text.includes('agent')) {
    return 'Agents negotiate factory pricing, run quality audits and manage orders for you. Open Community → Agents, compare skill tags and pricing, then press Connect to request an introduction — expect a reply within one business day.'
  }
  return 'I can help with sourcing, margins, blind-shipping compliance, supplier apps and store setup. Try asking about a product niche, landed cost, or which supplier to install first.'
}

export default function AiAssistant() {
  const { notify } = usePremium()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([
    { id: 'welcome', from: 'ai', text: 'Hi, I am the Safe Dropship AI Helper. Ask me about winning products, margins, suppliers or blind-shipping compliance.' },
  ])
  const [thinking, setThinking] = useState(false)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const openDrawer = () => setOpen(true)
    window.addEventListener('safedropship:open-ai', openDrawer)
    return () => window.removeEventListener('safedropship:open-ai', openDrawer)
  }, [])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, thinking, open])

  const send = (value: string) => {
    const text = value.trim()
    if (!text || thinking) return
    setMessages(current => [...current, { id: `u-${Date.now()}`, from: 'user', text }])
    setInput('')
    setThinking(true)
    window.setTimeout(() => {
      setMessages(current => [...current, { id: `a-${Date.now()}`, from: 'ai', text: answer(text) }])
      setThinking(false)
    }, 650)
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="Open Safe Dropship AI helper"
        className="sd-ai-fab fixed bottom-5 right-5 z-[60] flex h-12 w-12 items-center justify-center rounded-full text-white hover:scale-105"
      >
        <Bot className="h-6 w-6" />
        <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-400 text-[8px] font-bold text-emerald-950">AI</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[80] flex items-end justify-end bg-slate-950/30 p-3 sm:p-5" onClick={() => setOpen(false)}>
          <div className="sd-card flex h-[520px] w-full max-w-sm flex-col overflow-hidden" onClick={event => event.stopPropagation()}>
            <div className="sd-hero flex items-center gap-2 px-3.5 py-3 text-white">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20"><Sparkles className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold">Safe Dropship AI Helper</div>
                <div className="text-[9.5px] text-white/70">Sourcing · margins · compliance</div>
              </div>
              <button onClick={() => setOpen(false)} className="rounded p-1 hover:bg-white/15" aria-label="Close AI helper"><X className="h-4 w-4" /></button>
            </div>

            <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-3">
              {messages.map(message => (
                <div key={message.id} className={`flex ${message.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[11px] leading-relaxed ${message.from === 'user' ? 'rounded-br-sm text-white' : 'rounded-bl-sm border border-slate-200 bg-white text-slate-700'}`} style={message.from === 'user' ? { background: 'var(--sd-s)' } : undefined}>
                    {message.text}
                  </div>
                </div>
              ))}
              {thinking && <div className="w-fit rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-400">Thinking…</div>}
              {messages.length === 1 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {STARTERS.map(starter => (
                    <button key={starter} onClick={() => send(starter)} className="rounded-full border border-slate-200 bg-white px-2 py-1 text-left text-[9.5px] font-semibold text-slate-600 hover:border-[color:var(--sd-s)]">
                      {starter}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={event => { event.preventDefault(); send(input) }} className="flex items-center gap-1.5 border-t border-slate-200 p-2">
              <input value={input} onChange={event => setInput(event.target.value)} placeholder="Ask about products, margins or shipping" className="sd-input !py-2 !text-[11px]" aria-label="Ask the AI helper" />
              <button type="submit" disabled={thinking} className="flex h-8 w-8 items-center justify-center rounded-lg text-white disabled:opacity-50" style={{ background: 'var(--sd-s)' }} aria-label="Send">
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
            <div className="border-t border-slate-100 px-2 py-1 text-center text-[8.5px] text-slate-400">
              Answers are guidance, not financial advice · <button onClick={() => { notify('AI chat cleared'); setMessages([{ id: 'welcome-reset', from: 'ai', text: 'Fresh start. What are we sourcing today?' }]) }} className="underline">clear chat</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
