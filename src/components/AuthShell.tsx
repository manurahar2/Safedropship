import type { ReactNode } from 'react'
import { Shield } from 'lucide-react'
import { PRIMARY, YEAR } from '../data/authUi'

/** Left promo panel: the warehouse photo the site already ships, at full resolution. */
const HERO_IMAGE = '/products/warehouse.jpg'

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

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-md" style={{ background: PRIMARY }}>
        <Shield className="h-[18px] w-[18px] text-white" />
      </span>
      <span className={`text-[19px] font-extrabold leading-none tracking-tight ${light ? 'text-white' : 'text-[#1F2329]'}`}>
        SafeDropship
      </span>
    </div>
  )
}

const DEFAULT_STATS = ['1M+ products', '10+ global warehouses', '120+ couriers']

const DEFAULT_HEADLINE = <>Massive products,<br />you can source everything.</>

type Props = {
  /** The promise painted over the photo panel. */
  headline?: ReactNode
  blurb?: string
  stats?: string[]
  children: ReactNode
}

/**
 * The door to the workspace, in CJdropshipping's shape: a sharp photo panel with
 * the promise on the left, one white card on the right. Login and signup are two
 * separate pages that share this shell, so they stay identical in style.
 */
export default function AuthShell({ headline, blurb, stats = DEFAULT_STATS, children }: Props) {
  return (
    <div className="min-h-dvh bg-white text-[#1F2329] lg:flex">

      {/* ---- Promo panel, CJ-style: photo, logo on top, the promise at the bottom ---- */}
      <aside className="relative hidden overflow-hidden bg-[#0B1D3A] lg:block lg:w-[56%]">
        <img
          src={HERO_IMAGE}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,13,31,.62) 0%, rgba(6,13,31,.18) 34%, rgba(6,13,31,.16) 56%, rgba(6,13,31,.86) 100%)',
          }}
        />
        <div className="relative flex h-full flex-col justify-between px-10 py-9 xl:px-14 xl:py-11">
          <Brand light />

          <div className="text-white">
            <h2 className="max-w-[560px] text-[40px] font-extrabold leading-[1.14] tracking-tight xl:text-[48px]">
              {headline ?? DEFAULT_HEADLINE}
            </h2>
            <p className="mt-4 max-w-[440px] text-[14px] leading-relaxed text-white/85">
              {blurb ??
                'Source from vetted suppliers, connect your store and ship worldwide — one account, blind-safe fulfilment, live tracking.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px] font-semibold text-white/90">
              {stats.map((stat, index) => (
                <span key={stat} className="flex items-center gap-2">
                  {index > 0 && <span className="h-3 w-px bg-white/30" />}
                  {stat}
                </span>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* ---- Form panel ---- */}
      <main className="flex min-h-dvh flex-1 flex-col bg-white px-5 pb-6 pt-4 sm:px-8 lg:min-h-0 lg:px-12 lg:py-9">
        {/* Phone: the photo panel shrinks to a hero strip, so the page still opens
            on SafeDropship and the promise instead of a bare white form. */}
        <div className="lg:hidden">
          <div className="relative overflow-hidden rounded-xl bg-[#0B1D3A]">
            <img
              src={HERO_IMAGE}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(6,13,31,.74) 0%, rgba(6,13,31,.14) 48%, rgba(6,13,31,.9) 100%)',
              }}
            />
            <div className="relative flex h-[136px] flex-col justify-between px-4 py-3.5">
              <Brand light />
              <p className="max-w-[268px] text-[15.5px] font-extrabold leading-[1.25] tracking-tight text-white">
                {headline ?? DEFAULT_HEADLINE}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-6 lg:py-0">
          <div className="w-full max-w-[404px]">{children}</div>
        </div>

        <p className="text-center text-[11px] text-[#9AA1AB]">
          © {YEAR} SafeDropship — account-safe global dropshipping
        </p>
      </main>
    </div>
  )
}
