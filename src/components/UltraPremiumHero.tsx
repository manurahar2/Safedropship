import {
  ArrowRight, BadgeCheck, CheckCircle2, Crown, Globe2, Lock, ShieldCheck, Sparkles, Truck,
} from 'lucide-react'
import { usePlan } from '../data/planContext'
import { planLimitLine } from '../data/planService'

const trustPoints = [
  { icon: ShieldCheck, title: 'Blind-shipping enforced', note: 'No logo · no invoice · no insert' },
  { icon: Lock, title: 'Firebase-secured accounts', note: 'Password + social sign-in' },
  { icon: BadgeCheck, title: '12,000 verified factories', note: '5-point blind-safe audit' },
  { icon: Truck, title: 'Valid-tracking gatekeeper', note: 'Live carrier scan required' },
  { icon: Globe2, title: '14 sourcing hubs', note: 'CN · IN · KR · JP · US · UK' },
]

const liveRows = [
  { label: 'Account health', value: '100%', tone: 'text-emerald-400' },
  { label: 'Verified suppliers', value: '12,000+', tone: 'text-white' },
  { label: 'Average dispatch', value: '18 hrs', tone: 'text-white' },
  { label: 'Tracking verified', value: '99.4%', tone: 'text-emerald-400' },
]

export default function UltraPremiumHero({
  variant,
  name,
  onStart,
  onExplore,
  onNavigate,
}: {
  variant: 'landing' | 'dashboard'
  name?: string
  onStart?: () => void
  onExplore?: () => void
  onNavigate?: (id: string) => void
}) {
  const { plan, planId, requestUpgrade } = usePlan()
  const firstName = name?.trim().split(' ')[0]

  if (variant === 'dashboard') {
    return (
      <section className="relative overflow-hidden rounded-2xl border border-maroon-600/40 bg-gradient-to-r from-navy-950 via-navy-900 to-maroon-900/70 p-5 lg:p-6 shadow-xl shadow-maroon-900/20">
        <div className="pointer-events-none absolute -top-24 -right-10 h-56 w-56 rounded-full bg-maroon-600/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-slateblue-600/25 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.2em] text-amber-300">
              <Crown className="h-3 w-3" /> Ultra Premium Dropshipping
            </div>
            <h2 className="mt-2.5 text-xl lg:text-2xl font-extrabold">
              Welcome back{firstName ? `, ${firstName}` : ''}.
            </h2>
            <p className="mt-1 max-w-xl text-xs lg:text-sm text-slate-300">
              Every order blind-shipped, escrow-protected and tracking-verified before it reaches your buyer.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> 100% policy safe</span>
              <span className="inline-flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 text-slateblue-500" /> No logo, no invoice</span>
              <span className="inline-flex items-center gap-1.5"><Truck className="h-3.5 w-3.5 text-maroon-500" /> Live tracking gate</span>
            </div>
          </div>

          <div className="shrink-0 rounded-xl border border-glassborder bg-navy-950/70 p-4 lg:w-64">
            <div className="text-[10px] uppercase tracking-widest text-slate-500">Current plan</div>
            <div className="mt-1 flex items-center gap-1.5 text-lg font-bold">
              {plan.name}
              {planId !== 'free' && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">{planLimitLine(plan)}</div>
            <button
              onClick={() => requestUpgrade('Unlock multi-3PL blind repack, AI pricing, 15-minute sync and auto-fulfilment with Ultra Premium.')}
              className="mt-3 w-full rounded-lg maroon-btn px-3 py-2 text-xs font-semibold text-white"
            >
              {planId === 'enterprise' ? 'Talk to sales' : 'Upgrade plan'}
            </button>
            {onNavigate && (
              <button onClick={() => onNavigate('apps')} className="mt-2 w-full rounded-lg border border-glassborder px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5">
                Manage connected stores
              </button>
            )}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section
      id="ultra-premium"
      className="relative overflow-hidden rounded-3xl border border-maroon-600/40 bg-gradient-to-br from-navy-950 via-navy-900 to-maroon-900 p-6 lg:p-10 shadow-2xl shadow-maroon-900/30"
    >
      <div className="pointer-events-none absolute -top-28 -right-16 h-72 w-72 rounded-full bg-maroon-600/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-10 h-72 w-72 rounded-full bg-slateblue-600/30 blur-3xl" />

      <div className="relative grid gap-8 lg:grid-cols-[1.35fr_1fr] lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
            <Crown className="h-3.5 w-3.5" /> Ultra Premium Dropshipping
          </div>
          <h1 className="mt-4 text-[2.1rem] leading-[1.05] font-extrabold sm:text-4xl lg:text-5xl">
            Ultra Premium Dropshipping.
            <br />
            <span className="bg-gradient-to-r from-rose-300 via-amber-200 to-white bg-clip-text text-transparent">
              Zero account risk.
            </span>
          </h1>
          <p className="mt-4 max-w-xl text-sm lg:text-base text-slate-300">
            Source from 12,000 audited factories, blind-ship every parcel and sync eleven marketplaces — with
            escrow-protected orders, English-only listings and tracking that marketplaces actually accept.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button onClick={onStart} className="maroon-btn inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white">
              Create your free account <ArrowRight className="h-4 w-4" />
            </button>
            <button onClick={onExplore} className="inline-flex items-center gap-2 rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10">
              Explore the 300-SKU catalog
            </button>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { value: '11', label: 'marketplaces' },
              { value: '300', label: 'curated SKUs' },
              { value: '14', label: 'sourcing hubs' },
              { value: '24/7', label: 'cloud autopilot' },
            ].map(stat => (
              <div key={stat.label} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
                <div className="text-lg font-extrabold">{stat.value}</div>
                <div className="text-[10px] uppercase tracking-wide text-slate-400">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-navy-950/70 p-5 backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-300">
              <Sparkles className="h-4 w-4 text-amber-300" /> Live shield status
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> ALL CLEAR
            </span>
          </div>
          <div className="mt-4 divide-y divide-white/10">
            {liveRows.map(row => (
              <div key={row.label} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-slate-400">{row.label}</span>
                <span className={`font-bold ${row.tone}`}>{row.value}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Seller accounts on Ultra Premium keep their marketplace health above 99% while scaling past 10,000
            orders a month.
          </p>
        </div>
      </div>

      <div className="relative mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {trustPoints.map(point => {
          const Icon = point.icon
          return (
            <div key={point.title} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold leading-tight">{point.title}</div>
                <div className="text-[10px] text-slate-400">{point.note}</div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
