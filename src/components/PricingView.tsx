import { Check, Zap } from 'lucide-react'

export type PlanId = 'basic' | 'advanced' | 'pro' | 'enterprise'

const PLANS: { id: PlanId; name: string; monthly: number; yearly: number; stores: string; products: string; features: string[]; channels?: string }[] = [
  { id: 'basic', name: 'Basic', monthly: 0, yearly: 0, stores: 'Up to 3 Stores', products: '3,000 Products', features: ['Basic AliExpress/CJ Import', 'Manual Order Sync', 'Email Support'] },
  { id: 'advanced', name: 'Advanced', monthly: 19.90, yearly: 15.90, stores: 'Up to 10 Stores', products: '20,000 Products', features: ['Automated Pricing Rules', 'Bundle/BOGO Mapping', 'Supplier Optimizer', 'Auto Stock & Price Sync', 'Priority Email Support'] },
  { id: 'pro', name: 'Pro', monthly: 49.90, yearly: 39.90, stores: 'Up to 25 Stores', products: '75,000 Products', channels: 'Unlocks Amazon Global (US/UK/CA/IN), Flipkart, eBay, Etsy, Walmart & TikTok Shop', features: ['Zero-Click Auto-Order', 'AI Brand Cleaner', '5-Point Supplier Verification', 'Advanced Analytics', 'Priority Support'] },
  { id: 'enterprise', name: 'Enterprise', monthly: 499, yearly: 399, stores: '50+ Stores', products: '100,000+ Products', features: ['Dedicated 24/7 Cloud Engine', 'Priority API', 'Custom Rules', 'Dedicated Account Manager', 'SLA 99.9%'] },
]

const planColor: Record<PlanId, string> = {
  basic: 'border-glassborder',
  advanced: 'border-slateblue-500/40',
  pro: 'border-maroon-600',
  enterprise: 'border-amber-500/40',
}

export default function PricingView({ plan, setPlan, yearly, setYearly }: { plan: PlanId; setPlan: (p: PlanId) => void; yearly: boolean; setYearly: (y: boolean) => void }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold">Pricing & Billing</h1>
          <p className="text-sm text-slate-400 mt-1">Choose the plan that fits your dropshipping scale.</p>
        </div>
        <div className="flex items-center gap-3">
          <span className={`text-sm ${!yearly ? 'text-white font-semibold' : 'text-slate-400'}`}>Monthly</span>
          <button onClick={() => setYearly(!yearly)} className={`relative w-12 h-6 rounded-full transition ${yearly ? 'bg-emerald-500' : 'bg-slate-600'}`}>
            <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${yearly ? 'left-6' : 'left-0.5'}`} />
          </button>
          <span className={`text-sm ${yearly ? 'text-white font-semibold' : 'text-slate-400'}`}>Yearly <span className="text-emerald-400 text-xs">(20% off)</span></span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {PLANS.map(p => {
          const price = yearly ? p.yearly : p.monthly
          const isCurrent = plan === p.id
          const hot = p.id === 'pro'
          return (
            <div key={p.id} className={`glass-card rounded-2xl p-5 flex flex-col border-2 ${planColor[p.id]} ${hot ? 'ring-1 ring-maroon-600' : ''}`}>
              {hot && <div className="text-xs font-bold text-maroon-500 mb-2">MOST POPULAR</div>}
              <div className="text-xl font-bold">{p.name}</div>
              <div className="mt-3">
                <span className="text-4xl font-extrabold">${price.toFixed(2)}</span>
                <span className="text-base text-slate-400">/mo</span>
              </div>
              <div className="text-xs text-slate-400 mt-1">{yearly ? 'billed yearly' : 'billed monthly'}</div>
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm text-slate-200"><Zap className="w-4 h-4 text-maroon-500" />{p.stores}</div>
                <div className="flex items-center gap-2 text-sm text-slate-200"><Zap className="w-4 h-4 text-maroon-500" />{p.products}</div>
              </div>
              {p.channels && <div className="mt-3 text-xs text-emerald-400 font-medium">{p.channels}</div>}
              <ul className="mt-4 space-y-2 flex-1">
                {p.features.map(f => (
                  <li key={f} className="flex items-start gap-2 text-sm text-slate-300">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />{f}
                  </li>
                ))}
              </ul>
              <button onClick={() => setPlan(p.id)}
                className={`mt-6 w-full py-2.5 rounded-lg font-semibold transition ${isCurrent ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-400' : (hot ? 'maroon-btn text-white' : 'border border-glassborder text-white hover:bg-white/5')}`}>
                {isCurrent ? 'Current Plan' : 'Select Plan'}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}