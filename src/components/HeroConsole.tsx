import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronLeft, ChevronRight, Flame, Radio, ShieldCheck, Sparkles } from 'lucide-react'
import { categories, categoryBySlug, quickServiceRows } from '../data/marketplace'
import { categoryIcons, serviceIcons } from './categoryIcons'
import { CourierDirectory } from './ShippingProvider'

const slides = [
  {
    kicker: 'Top Selling · China → Worldwide',
    title: 'Magnetic Wireless Charging Stand',
    copy: '15W Qi aluminium foldable stand · $6.40 landed · sells at $34.99 on Amazon US. Blind-safe, no invoice, 4-day express.',
    cta: 'Sell It Now',
    productId: '1',
    tone: 'from-maroon-700/80 via-navy-900 to-slateblue-600/70',
    stat: '$28.59 net / unit',
  },
  {
    kicker: 'Kitchen viral · CJ Yiwu Hub',
    title: 'Portable Blender Pro 400 ml',
    copy: 'Six-blade Tritan cup with 18 blends per charge — 3,140 units sold in 30 days across Shopify and TikTok Shop.',
    cta: 'Sell It Now',
    productId: '2',
    tone: 'from-slateblue-600/80 via-navy-900 to-maroon-700/60',
    stat: '3,140 units / 30d',
  },
  {
    kicker: 'High ticket · 1688 Shenzhen',
    title: '12-in-1 USB-C Docking Station',
    copy: 'Dual 4K60Hz, 100W PD, CNC aluminium. Only 9 verified sellers hold this SKU — buy-box control is realistic.',
    cta: 'Sell It Now',
    productId: '5',
    tone: 'from-navy-950 via-slateblue-600/60 to-maroon-700/70',
    stat: '$65.20 net / unit',
  },
]

/* Each shortcut opens the workspace section that actually does that job. */
const SERVICE_VIEW: Record<string, string> = {
  'top-selling': 'products',
  'free-store': 'stores',
  escrow: 'wallet',
  prime: 'prime',
  odm: 'sourcing',
  blind: 'packaging',
  pod: 'customization',
  'fast-shipping': 'shipping-calc',
  fulfilment: '3pl',
  'buy-store': 'stores',
  payment: 'wallet',
}

const liveDeliveries = [
  { flag: '🇺🇸', text: 'Amazon US · SD-1042 blind-packed in Shenzhen', eta: 'DHL · 3 days' },
  { flag: '🇬🇧', text: 'eBay UK · SD-1044 neutral carton sealed', eta: 'SD Express · 5 days' },
  { flag: '🇮🇳', text: 'Flipkart · SD-1046 FNSKU labels applied', eta: 'BlueDart · 2 days' },
  { flag: '🇦🇪', text: 'Noon UAE · SD-1049 dual-language lock confirmed', eta: 'Aramex · 8 days' },
  { flag: '🇩🇪', text: 'Amazon DE · SD-1051 invoice removed at prep', eta: 'UPS · 4 days' },
]

export default function HeroConsole({ onPickCategory }: { onPickCategory: (slug: string) => void }) {
  const navigate = useNavigate()
  const [slide, setSlide] = useState(0)
  const [hovered, setHovered] = useState<string | null>(null)
  const [ticker, setTicker] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => setSlide(current => (current + 1) % slides.length), 6000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => setTicker(current => (current + 1) % liveDeliveries.length), 3800)
    return () => window.clearInterval(id)
  }, [])

  const openService = (key: string) => {
    if (key === 'ads') { navigate('/apps'); return }
    navigate(`/dashboard?v=${SERVICE_VIEW[key] ?? 'products'}`)
  }

  const active = slides[slide]
  const flyout = hovered ? categoryBySlug(hovered) : undefined
  const shownDeliveries = [0, 1, 2].map(offset => liveDeliveries[(ticker + offset) % liveDeliveries.length])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_300px] gap-4">
      {/* Left · 14 categories with hover flyout */}
      <div className="glass-card rounded-xl p-2 relative">
        <div className="px-2 pt-2 pb-1 text-[10px] uppercase tracking-[0.18em] text-slate-400">All Categories · 14</div>
        <div className="space-y-0.5">
          {categories.map(category => {
            const Icon = categoryIcons[category.slug]
            return (
              <div key={category.slug} className="relative" onMouseEnter={() => setHovered(category.slug)} onMouseLeave={() => setHovered(null)}>
                <button
                  onClick={() => onPickCategory(category.slug)}
                  className="w-full flex items-center gap-2.5 px-2 py-[7px] rounded-lg text-[12.5px] text-slate-300 hover:bg-maroon-700/20 hover:text-white transition border border-transparent hover:border-maroon-600/40"
                >
                  {Icon && <Icon className="w-3.5 h-3.5 text-slate-500" />}
                  <span className="flex-1 text-left truncate">{category.name}</span>
                  <ChevronRight className="w-3 h-3 text-slate-600" />
                </button>
              </div>
            )
          })}
        </div>

        {flyout && (
          <div className="hidden lg:block absolute left-full top-0 ml-2 w-64 z-30 rounded-xl border border-glassborder bg-navy-800 shadow-2xl p-3">
            <div className="text-xs font-bold text-white">{flyout.name}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{flyout.subs.length} subcategories · verified hubs</div>
            <div className="mt-2 space-y-0.5">
              {flyout.subs.map(sub => (
                <button
                  key={sub}
                  onClick={() => onPickCategory(flyout.slug)}
                  className="w-full text-left px-2 py-1.5 rounded-md text-[11.5px] text-slate-300 hover:bg-maroon-700/25 hover:text-white transition"
                >
                  {sub}
                </button>
              ))}
            </div>
            <button onClick={() => onPickCategory(flyout.slug)} className="mt-2 w-full py-1.5 rounded-md maroon-btn text-[11px] font-semibold text-white">
              Browse {flyout.name} →
            </button>
          </div>
        )}
      </div>

      {/* Center · hero carousel + 12-icon quick services */}
      <div className="space-y-4 min-w-0">
        <div className={`relative rounded-xl overflow-hidden border border-glassborder bg-gradient-to-br ${active.tone} min-h-[258px]`}>
          <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-white/5 blur-2xl" />
          <div className="relative p-5 sm:p-7 flex flex-col h-full min-h-[258px]">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#F8E7C0]">
              <Flame className="w-3.5 h-3.5" /> {active.kicker}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-2 leading-tight">{active.title}</h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-md">{active.copy}</p>
            <div className="mt-auto pt-4 flex flex-wrap items-center gap-3">
              <button
                onClick={() => navigate(`/dashboard/product/${active.productId}`)}
                className="maroon-btn text-white text-sm font-bold px-5 py-2.5 rounded-lg flex items-center gap-2"
              >
                {active.cta} <ArrowRight className="w-4 h-4" />
              </button>
              <span className="px-2.5 py-1 rounded-full bg-navy-950/60 border border-glassborder text-[11px] font-semibold text-emerald-300">
                {active.stat}
              </span>
              <span className="hidden sm:flex items-center gap-1 text-[10px] text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Blind-safe verified
              </span>
            </div>
            <div className="absolute bottom-3 right-4 flex items-center gap-1.5">
              <button aria-label="Previous slide" onClick={() => setSlide((slide - 1 + slides.length) % slides.length)} className="p-1.5 rounded-md bg-navy-950/50 hover:bg-navy-950/80">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              {slides.map((item, index) => (
                <button key={item.title} aria-label={`Slide ${index + 1}`} onClick={() => setSlide(index)} className={`h-1.5 rounded-full transition-all ${index === slide ? 'w-5 bg-white' : 'w-1.5 bg-white/40'}`} />
              ))}
              <button aria-label="Next slide" onClick={() => setSlide((slide + 1) % slides.length)} className="p-1.5 rounded-md bg-navy-950/50 hover:bg-navy-950/80">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {quickServiceRows.flat().map(service => {
            const Icon = serviceIcons[service.key]
            return (
              <button
                key={service.key}
                onClick={() => openService(service.key)}
                className="glass-card rounded-lg px-1.5 py-2.5 flex flex-col items-center gap-1.5 hover:border-maroon-600/50 hover:bg-maroon-700/10 transition group"
                title={service.sub}
              >
                {Icon && <Icon className="w-4 h-4 text-maroon-500 group-hover:text-white transition" />}
                <span className="text-[10px] font-semibold leading-tight text-center text-slate-200">{service.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Right · courier directory + live delivery ticker */}
      <div className="space-y-4">
        <CourierDirectory dense />
        <div className="glass-card rounded-xl p-4">
          <div className="text-sm font-semibold flex items-center gap-2 mb-2">
            <Radio className="w-4 h-4 text-emerald-400" /> Live delivery ticker
            <span className="ml-auto flex items-center gap-1 text-[10px] text-emerald-400"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> live</span>
          </div>
          <div className="space-y-1.5">
            {shownDeliveries.map(delivery => (
              <div key={delivery.text} className="flex items-start gap-2 text-[11px] text-slate-300 border-b border-glassborder/50 last:border-0 pb-1.5 last:pb-0">
                <span>{delivery.flag}</span>
                <span className="flex-1 leading-snug">{delivery.text}</span>
                <span className="text-[10px] text-slate-500 whitespace-nowrap">{delivery.eta}</span>
              </div>
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-[10px] text-slate-500">
            <Sparkles className="w-3 h-3 text-maroon-500" /> Every parcel clears the valid-tracking gatekeeper before it ships
          </div>
        </div>
      </div>
    </div>
  )
}

