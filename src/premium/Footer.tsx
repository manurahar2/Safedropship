import {
  AtSign, Camera, MessageCircle, Music2, Send, Share2, Users, Video, type LucideIcon,
} from 'lucide-react'
import { usePremium } from './context'

const COLUMNS: { title: string; links: string[] }[] = [
  {
    title: 'About Safe Dropship',
    links: ['Our Offers', 'Overview', 'About Us', 'Contact Us', 'Careers', 'Payment Methods', 'Safe Dropship vs Others'],
  },
  { title: 'Community', links: ['Mentors', 'Elites', 'Agents', 'Partners', 'Safe Dropship Hub'] },
  { title: 'Solutions', links: ['3PL Fulfillment', 'Custom Packaging', 'Fulfillment Fees', 'Quality Inspection', 'Tracking Orders', 'Shipping Cost and Delivery Time'] },
  { title: 'Support', links: ['Improper Products Report', '24/7 Support', 'Help Center', 'Ticket'] },
  { title: 'Sourcing', links: ['Product Sourcing Request', 'Sourcing Agent', 'Print on Demand', 'ODM', 'Quality Assurance', 'Global Products', 'Safe Dropship Supplier', 'Bulk Purchase', 'Ready to Ship'] },
  { title: 'Programs', links: ['Credit Service', 'Affiliate', 'Safe Dropship Prime', 'Payment Agency', 'Safe Dropship Ads', 'Blog', 'Google Chrome Extension', 'API', 'Safe Dropship MCP'] },
  { title: 'Integrations', links: ['Shopify', 'WED2C', 'WooCommerce', 'TikTok Shop', 'Temu', 'Amazon', 'Shoplazza', 'Nuvemshop', 'AliExpress', 'eBay', 'Etsy', 'Mercado', 'Lazada', 'Shopee'] },
]

const YEAR = new Date().getFullYear()

const PAYMENTS = ['Visa', 'Mastercard', 'Maestro', 'Klarna', 'American Express', 'Discover', 'Wire Transfer', 'PayPal', 'Payoneer', 'Stripe', 'UPI']

const SOCIALS: { label: string; href: string; icon: LucideIcon }[] = [
  { label: 'Discord', href: 'https://discord.com', icon: MessageCircle },
  { label: 'WhatsApp', href: 'https://www.whatsapp.com', icon: Send },
  { label: 'Facebook', href: 'https://www.facebook.com', icon: Users },
  { label: 'X', href: 'https://x.com', icon: AtSign },
  { label: 'YouTube', href: 'https://www.youtube.com', icon: Video },
  { label: 'Instagram', href: 'https://www.instagram.com', icon: Camera },
  { label: 'LinkedIn', href: 'https://www.linkedin.com', icon: Share2 },
  { label: 'TikTok', href: 'https://www.tiktok.com', icon: Music2 },
]

/** Enterprise footer — every link opens a dedicated information view. */
export default function Footer() {
  const { openInfo, go } = usePremium()

  const open = (column: string, link: string) => {
    openInfo(link, [
      `${link} is part of ${column} at Safe Dropship.`,
      column === 'Integrations'
        ? `Connect ${link} from the App Store. Installation adds it to your sidebar; authorization happens on ${link}'s own secure page, and Safe Dropship never asks for a customer API key.`
        : column === 'Support'
          ? 'Our support desk is staffed 24/7 with a median first reply of 11 minutes. Open a ticket for order-specific issues so we can attach the order and tracking record.'
          : column === 'Sourcing'
            ? 'Send a sourcing brief with target price and quantity. Verified factories reply with quotes, samples and tiered pricing; escrow releases only after delivery is confirmed.'
            : 'A full guide is available inside the Help Center, including the policies, fees and step-by-step workflows behind this page.',
      'Everything on Safe Dropship is blind-shipped: no supplier logo, invoice, price tag or promotional insert leaves our prep hubs.',
    ])
  }

  return (
    <footer className="mt-6 bg-[#0B1220] text-slate-300">
      <div className="mx-auto w-full max-w-[1700px] px-4 py-7 lg:px-6">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {COLUMNS.map(column => (
            <div key={column.title}>
              <div className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white">{column.title}</div>
              <ul className="space-y-1">
                {column.links.map(link => (
                  <li key={link}>
                    <button onClick={() => open(column.title, link)} className="text-left text-[10.5px] leading-snug text-slate-400 hover:text-white hover:underline">
                      {link}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {PAYMENTS.map(payment => (
              <span key={payment} className="rounded border border-white/15 bg-white/5 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-slate-300">{payment}</span>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-semibold text-slate-400">Follow Safe Dropship</span>
            {SOCIALS.map(social => {
              const Icon = social.icon
              return (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  title={social.label}
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/5 text-slate-300 hover:border-white/40 hover:bg-white/15 hover:text-white"
                >
                  <Icon className="h-3.5 w-3.5" />
                </a>
              )
            })}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-[9.5px] text-slate-500">
          <span>© {YEAR} Safe Dropship. All rights reserved.</span>
          <button onClick={() => go('prime')} className="hover:text-slate-300">Safe Dropship Prime</button>
          <button onClick={() => openInfo('Terms of Service', ['Safe Dropship provides sourcing, fulfilment and software services. Supplier prices and delivery windows are estimates until an order is confirmed.', 'Blind-shipping compliance is enforced on every order. Accounts that attempt to include supplier invoices or branding are suspended.'])} className="hover:text-slate-300">Terms</button>
          <button onClick={() => openInfo('Privacy Policy', ['We store the minimum account data needed to run your workspace. Supplier authorization happens on the supplier side and no supplier credential is stored in your browser.', 'You can export or delete your workspace data from Settings → Account Security.'])} className="hover:text-slate-300">Privacy</button>
          <span className="ml-auto flex items-center gap-1 text-emerald-400">● All systems operational</span>
        </div>
      </div>
    </footer>
  )
}
