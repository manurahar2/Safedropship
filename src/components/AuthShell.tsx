import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { PRIMARY } from '../data/authUi'
import SiteHeader from './auth/SiteHeader'
import MarketingSections from './auth/MarketingSections'
import SiteFooter from './auth/SiteFooter'

/**
 * The hero photograph: a bright product flat-lay, not the warehouse shelf shot —
 * the boxes read as a logistics brochure, while the point of the page is the
 * catalogue a seller gets to shop.
 */
const HERO_IMAGE = '/media/hero-products.jpg'

export function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
      <path fill="#4285F4" d="M21.6 12.23c0-.68-.06-1.33-.18-1.96H12v3.7h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.89-1.74 2.99-4.3 2.99-7.26z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.61-2.43l-3.23-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.75-5.59-4.1H3.06v2.58A10 10 0 0 0 12 22z" />
      <path fill="#FBBC05" d="M6.41 13.93a6 6 0 0 1 0-3.84V7.51H3.06a10 10 0 0 0 0 8.99l3.35-2.57z" />
      <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.86-2.86A9.6 9.6 0 0 0 12 2 10 10 0 0 0 3.06 7.51l3.35 2.58C7.2 7.73 9.4 5.98 12 5.98z" />
    </svg>
  )
}

const DEFAULT_STATS = ['1M+ products', '10+ warehouses', '1.5M+ stores', '120+ couriers']

const DEFAULT_HEADLINE = <>Massive products,<br />you can source everything.</>

const PROMISES = [
  'Free plan — browse, price and list without a card',
  'Blind-safe parcels, no supplier invoice inside',
  'Live tracking on 120+ couriers in one dashboard',
]

type Props = {
  variant: 'login' | 'signup'
  /** The promise painted beside the card. */
  headline?: ReactNode
  blurb?: string
  stats?: string[]
  children: ReactNode
}

/**
 * The door to the workspace, in CJdropshipping's shape rather than a small card
 * on white: a full header, a photo hero that carries the form, then a long scroll
 * of proof — numbers, reasons, catalogue, fulfilment, integrations, support and
 * answers — before the footer. Login and signup are two pages sharing this shell.
 */
export default function AuthShell({ variant, headline, blurb, stats = DEFAULT_STATS, children }: Props) {
  return (
    <div id="top" className="min-h-dvh bg-white text-[#12161C]">
      <SiteHeader variant={variant} />

      <section className="relative overflow-hidden bg-[#FFF8F4]">
        <img
          src={HERO_IMAGE}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[58%] object-cover object-center lg:block"
          style={{
            maskImage: 'linear-gradient(90deg, transparent 0%, #000 30%)',
            WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, #000 30%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 hidden lg:block"
          style={{
            background:
              'linear-gradient(90deg, #FFF8F4 0%, #FFF8F4 34%, rgba(255,248,244,.72) 50%, rgba(255,248,244,.16) 72%, rgba(255,248,244,0) 100%)',
          }}
        />

        <div className="relative mx-auto grid max-w-[1200px] gap-8 px-5 py-8 sm:px-6 lg:grid-cols-[1.04fr_.96fr] lg:items-center lg:gap-12 lg:py-14">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#F6C3AE] bg-white/80 px-3 py-1 text-[11.5px] font-bold text-[#B33C14]">
              Free to join — pay only when you order
            </span>

            <h1 className="mt-4 text-[31px] font-extrabold leading-[1.1] tracking-tight text-[#12161C] sm:text-[40px] lg:text-[50px]">
              {headline ?? DEFAULT_HEADLINE}
            </h1>

            <p className="mt-4 max-w-[520px] text-[14px] leading-relaxed text-[#5B6472] sm:text-[15px]">
              {blurb ??
                'Source from vetted suppliers, connect your store and ship worldwide — one account, blind-safe fulfilment and live tracking from the first order.'}
            </p>

            <ul className="mt-5 space-y-2.5">
              {PROMISES.map(promise => (
                <li key={promise} className="flex items-start gap-2.5 text-[13.5px] text-[#374151]">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full" style={{ background: '#FFE7DD' }}>
                    <Check className="h-3 w-3" style={{ color: PRIMARY }} />
                  </span>
                  {promise}
                </li>
              ))}
            </ul>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-bold text-[#6B7280]">
              {stats.map((stat, index) => (
                <span key={stat} className="flex items-center gap-2">
                  {index > 0 && <span className="h-3 w-px bg-[#D9DDE3]" />}
                  {stat}
                </span>
              ))}
            </div>
          </div>

          <div>
            <div className="mx-auto w-full max-w-[430px] rounded-2xl border border-[#EAECEF] bg-white p-6 shadow-[0_24px_60px_-28px_rgba(16,24,40,.45)] sm:p-7">
              {children}
            </div>
            <p className="mx-auto mt-3 max-w-[430px] text-center text-[11.5px] leading-relaxed text-[#8A9099]">
              Secured by Firebase Auth · free to join · no card required
            </p>
          </div>
        </div>
      </section>

      <MarketingSections />
      <SiteFooter />
    </div>
  )
}
