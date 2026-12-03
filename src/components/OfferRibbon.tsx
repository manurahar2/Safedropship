import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Crown, Gift, ShieldCheck, Sparkles, X } from 'lucide-react'

const offers = [
  '🔥 SafeDropship Launch Offer: $0 Monthly Fee + Free 3PL Blind Re-Packaging on Your First 50 Orders | Claim Offer →',
  '🛡️ 100% Amazon, eBay, Etsy & Flipkart Policy-Safe Shield • Auto Chinese/Korean-to-English Translation Active →',
  '🌍 New lanes live: China → UAE, Turkey & Brazil • 4–7 day blind-safe express with zero supplier invoices →',
  '🏭 12,000+ verified factories onboard • Gmarket Korea, Coupang & Rakuten Japan import with English Lock →',
  '💸 Escrow-protected B2B credit line up to $50,000 • Same-day supplier payout, zero FX markup →',
]

const perks = [
  { icon: Gift, title: '$0 monthly fee', copy: 'No platform subscription on the launch tier — you only pay per fulfilled order.' },
  { icon: ShieldCheck, title: 'Free blind re-pack × 50', copy: 'Our 3PL strips supplier invoices, logos and inserts on your first 50 orders, on us.' },
  { icon: Sparkles, title: 'English Lock included', copy: 'Chinese, Korean and Japanese listings are translated into clean English before publish.' },
  { icon: Crown, title: 'Prime queue', copy: 'Priority prep slots and 24h dispatch on every launch-tier order for 30 days.' },
]

export default function OfferRibbon() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  return (
    <>
      <div className="relative w-full bg-maroon-700 border-b border-maroon-600/60 overflow-hidden shrink-0">
        <button
          onClick={() => setOpen(true)}
          className="block w-full text-left group"
          aria-label="Open SafeDropship launch offer and workspace"
        >
          <div className="flex w-max ribbon-track group-hover:[animation-play-state:paused]">
            {[0, 1].map(copy => (
              <div key={copy} className="flex shrink-0">
                {offers.map((offer, index) => (
                  <span
                    key={`${copy}-${index}`}
                    className="px-8 py-2 text-[11.5px] sm:text-xs font-semibold tracking-wide text-[#F8E7C0] whitespace-nowrap hover:text-white transition"
                  >
                    {offer}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button aria-label="Close offer" onClick={() => setOpen(false)} className="absolute inset-0 bg-navy-950/85 backdrop-blur-sm" />
          <div className="relative w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border border-maroon-600/40 bg-navy-900 shadow-2xl">
            <div className="relative p-6 bg-gradient-to-br from-maroon-700/60 via-navy-900 to-slateblue-600/30 border-b border-glassborder">
              <button onClick={() => setOpen(false)} className="absolute top-4 right-4 p-2 rounded-lg hover:bg-white/10"><X className="w-4 h-4" /></button>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-[11px] font-bold text-[#F8E7C0] mb-3">
                <Gift className="w-3.5 h-3.5" /> LAUNCH OFFER · ENDS 31 DEC
              </div>
              <h2 className="text-2xl font-extrabold leading-tight">$0 Monthly Fee + Free 3PL Blind Re-Packaging</h2>
              <p className="text-sm text-slate-300 mt-2">
                Your first 50 orders ship from our own prep hub with invoices, supplier logos and promo inserts removed — so every parcel
                is Amazon, eBay, Etsy and Flipkart policy-safe from day one.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="px-3 py-1.5 rounded-lg bg-navy-950/70 border border-glassborder text-xs font-bold tracking-[0.18em] text-[#F8E7C0]">
                  CODE · SAFEBLIND50
                </span>
                <span className="text-[11px] text-slate-400">Applied automatically at checkout</span>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                {perks.map(perk => {
                  const Icon = perk.icon
                  return (
                    <div key={perk.title} className="glass-card rounded-xl p-3.5">
                      <Icon className="w-4 h-4 text-maroon-500 mb-2" />
                      <div className="text-sm font-semibold">{perk.title}</div>
                      <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">{perk.copy}</div>
                    </div>
                  )
                })}
              </div>

              <div className="rounded-xl border border-glassborder p-3.5 space-y-1.5">
                {['Instant workspace · no card required', 'Shipping lanes from 14 countries live', 'Escrow + blind lock active on every order'].map(line => (
                  <div key={line} className="flex items-center gap-2 text-xs text-slate-300">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> {line}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => { setOpen(false); navigate('/dashboard') }}
                  className="maroon-btn text-white text-sm font-semibold px-5 py-2.5 rounded-lg flex items-center gap-2"
                >
                  Claim offer & open workspace <ArrowRight className="w-4 h-4" />
                </button>
                <button onClick={() => setOpen(false)} className="px-5 py-2.5 rounded-lg border border-glassborder text-sm font-semibold hover:bg-white/5">
                  Keep browsing
                </button>
              </div>
              <p className="text-[10px] text-slate-500">Offer applies to new seller workspaces. Blind re-pack credit is applied per first-50 fulfilled units.</p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
