import { X, FileText, ShieldCheck, RefreshCw, AlertTriangle } from 'lucide-react'

const POLICIES: Record<string, { title: string; icon: any; body: string[] }> = {
  terms: {
    title: 'Terms of Service',
    icon: FileText,
    body: [
      'By using SafeDropship you agree to these Terms. SafeDropship provides a dropshipping, B2B sourcing and FBA automation platform. You are responsible for the products you list and sell, including compliance with marketplace policies (Amazon, eBay, Etsy, Shopify, Flipkart, TikTok Shop).',
      'Accounts may be suspended for fraud, counterfeit goods, or repeated policy violations. Subscription fees are billed monthly or yearly as selected. Refunds follow the Refund & Dispute Policy.',
      'SafeDropship is not a party to the sale between you and your buyer; we facilitate sourcing, fulfillment and compliance tooling. Liability is limited to fees paid in the preceding 12 months.',
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    icon: ShieldCheck,
    body: [
      'We collect account, store-connection, order and usage data to operate the platform. Payment credentials are processed by Razorpay, PayPal or Payoneer and are never stored by SafeDropship.',
      'Personal data is encrypted at rest and in transit. We do not sell user data. You may request export or deletion of your data at any time from Account Settings.',
      'Cookies are used for session management and analytics. Third-party integrations receive only the data required to perform their function.',
    ],
  },
  refund: {
    title: 'Refund & Dispute Policy',
    icon: RefreshCw,
    body: [
      'Buyers and sellers may open a dispute ticket on any order for: Damaged Item, Wrong Variant, Lost Parcel or Supplier Invoice Leak. Evidence (photo/video) may be uploaded.',
      'Resolution options: Full Refund, Partial Refund or Free Re-Shipment. Escrow holds funds until the dispute is resolved by SafeDropship mediation.',
      'Refunds are processed to the original payment method within 5–10 business days after a decision. Fraudulent disputes result in account review.',
    ],
  },
  counterfeit: {
    title: 'Anti-Counterfeit & Marketplace Compliance Policy',
    icon: AlertTriangle,
    body: [
      'SafeDropship prohibits listing counterfeit, replica or trademark-infringing products. The AI Policy & Trademark Sanitizer strips restricted brand words and watermarks before publish.',
      'Every outgoing order carries a blind-shipping lock: no supplier logos, invoices or promo inserts. Tracking is gated behind live carrier scans. Listings auto-pause when supplier stock drops below 5 units.',
      'Violations may result in immediate suspension and reporting to the relevant marketplace and authorities. Suppliers are 5-point verified before going live.',
    ],
  },
}

export default function LegalModal({ kind, onClose }: { kind: keyof typeof POLICIES | null; onClose: () => void }) {
  if (!kind) return null
  const policy = POLICIES[kind]
  const Icon = policy.icon
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-navy-950/80 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl glass-card rounded-2xl p-6 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Icon className="w-5 h-5 text-maroon-500" />
            <div className="font-semibold text-lg">{policy.title}</div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10"><X className="w-4 h-4" /></button>
        </div>
        <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
          {policy.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className="mt-5 text-[10px] text-slate-500">Last updated: December 2026 · Ready for Razorpay / PayPal / Payoneer & marketplace verification.</div>
      </div>
    </div>
  )
}

