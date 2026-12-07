import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, Globe2, Shield } from 'lucide-react'
import { PRIMARY, YEAR } from '../../data/authUi'
import LegalModal from '../LegalModal'

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: 'Source',
    links: [
      { label: 'Trending products', href: '#products' },
      { label: 'Supplier network', href: '#network' },
      { label: 'Landed-cost calculator', href: '#why' },
      { label: 'Category catalogue', href: '#products' },
    ],
  },
  {
    title: 'Fulfillment',
    links: [
      { label: 'Global warehouses', href: '#fulfillment' },
      { label: 'Blind-safe packaging', href: '#blind' },
      { label: 'Carrier network', href: '#network' },
      { label: 'Order tracking', href: '#faq' },
    ],
  },
  {
    title: 'Platform',
    links: [
      { label: 'Store connections', href: '#stores' },
      { label: 'Policy sanitizer', href: '#why' },
      { label: 'Disputes & refunds', href: '#faq' },
      { label: 'Pricing', href: '#faq' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Why SafeDropship', href: '#why' },
      { label: 'Help center', href: '#support' },
      { label: 'Sourcing guides', href: '#support' },
      { label: 'Contact', href: '#support' },
    ],
  },
]

const SOCIALS = ['Facebook', 'Instagram', 'YouTube', 'LinkedIn']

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
            <div className="mt-5 flex items-center gap-2">
              {SOCIALS.map(label => (
                <span
                  key={label}
                  title={label}
                  aria-label={label}
                  className="flex h-8 cursor-pointer items-center justify-center rounded-full bg-white/10 px-3 text-[11px] font-semibold text-white/80 transition hover:bg-white/20 hover:text-white"
                >
                  {label}
                </span>
              ))}
            </div>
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
            <span className="flex items-center gap-1.5">
              <Globe2 className="h-3.5 w-3.5" />
              English · USD
              <ChevronDown className="h-3 w-3" />
            </span>
          </div>
        </div>
      </div>

      <LegalModal kind={policy} onClose={() => setPolicy(null)} />
    </footer>
  )
}
