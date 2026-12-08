import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Shield } from 'lucide-react'
import { PRIMARY, YEAR } from '../../data/authUi'
import LegalModal from '../LegalModal'

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: 'Source',
    links: [
      { label: 'Trending products', href: '/#catalog' },
      { label: 'Supplier network', href: '/#features' },
      { label: 'Landed-cost calculator', href: '/#roi' },
      { label: 'Category catalogue', href: '/#catalog' },
    ],
  },
  {
    title: 'Fulfillment',
    links: [
      { label: 'Global warehouses', href: '/#features' },
      { label: 'Blind-safe packaging', href: '/#shield' },
      { label: 'Carrier network', href: '/#shield' },
      { label: 'Order tracking', href: '/#faq' },
    ],
  },
  {
    title: 'Platform',
    links: [
      { label: 'Store connections', href: '/#features' },
      { label: 'Policy sanitizer', href: '/#shield' },
      { label: 'Disputes & refunds', href: '/#faq' },
      { label: 'Pricing', href: '/#pricing' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Why SafeDropship', href: '/#shield' },
      { label: 'Help center', href: '/#faq' },
      { label: 'Sourcing guides', href: '/#features' },
      { label: 'Contact', href: 'mailto:support@safedropship.com' },
    ],
  },
]

/** The long footer CJdropshipping closes its pages with: link columns, legal, locale. */
export default function SiteFooter() {
  const [policy, setPolicy] = useState<'terms' | 'privacy' | null>(null)

  return (
    <footer className="border-t border-[#E9ECF0] bg-[#0B1D3A] text-white">
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1.2fr_2.4fr]">
          <div>
            <Link to="/" className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-md" style={{ background: PRIMARY }}>
                <Shield className="h-[18px] w-[18px] text-white" />
              </span>
              <span className="text-[18px] font-extrabold tracking-tight">SafeDropship</span>
            </Link>
            <p className="mt-4 max-w-[300px] text-[13px] leading-relaxed text-white/60">
              Account-safe global dropshipping: vetted suppliers, blind-safe fulfilment and
              live tracking from one workspace.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {COLUMNS.map(column => (
              <div key={column.title}>
                <div className="text-[13px] font-bold text-white">{column.title}</div>
                <ul className="mt-3 space-y-2">
                  {column.links.map(link => (
                    <li key={link.label}>
                      <a href={link.href} className="cursor-pointer text-[12.5px] text-white/60 transition hover:text-white">
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-4 border-t border-white/10 pt-6 text-[12px] text-white/55 sm:flex-row sm:items-center sm:justify-between">
          <p>© {YEAR} SafeDropship — account-safe global dropshipping. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button type="button" onClick={() => setPolicy('terms')} className="cursor-pointer transition hover:text-white">
              Terms of Service
            </button>
            <button type="button" onClick={() => setPolicy('privacy')} className="cursor-pointer transition hover:text-white">
              Privacy Policy
            </button>
          </div>
        </div>
      </div>

      <LegalModal kind={policy} onClose={() => setPolicy(null)} />
    </footer>
  )
}
