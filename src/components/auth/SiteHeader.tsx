import { Link } from 'react-router-dom'
import { ChevronDown, Globe2, Shield } from 'lucide-react'
import { PRIMARY } from '../../data/authUi'

const NAV = [
  { label: 'Products', href: '#products' },
  { label: 'Supplier network', href: '#network' },
  { label: 'Fulfillment', href: '#fulfillment' },
  { label: 'Why SafeDropship', href: '#why' },
  { label: 'FAQ', href: '#faq' },
]

/**
 * The top bar of the login and signup pages, in the shape CJdropshipping uses:
 * brand on the left, the marketplace's sections in the middle, language and the
 * account action on the right. The section links are anchors on the same page, so
 * a signed-out visitor never lands on a route that would bounce them back.
 */
export default function SiteHeader({ variant }: { variant: 'login' | 'signup' }) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#E9ECF0] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-5 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-md" style={{ background: PRIMARY }}>
            <Shield className="h-[18px] w-[18px] text-white" />
          </span>
          <span className="text-[18px] font-extrabold leading-none tracking-tight text-[#12161C]">
            SafeDropship
          </span>
        </Link>

        <nav className="hidden flex-1 items-center gap-6 pl-6 text-[13.5px] font-medium text-[#4B5563] lg:flex">
          {NAV.map(item => (
            <a key={item.label} href={item.href} className="cursor-pointer transition hover:text-[#12161C]">
              {item.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2.5 sm:gap-3">
          <span className="hidden cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-[12.5px] font-medium text-[#4B5563] transition hover:bg-[#F6F7F9] sm:flex">
            <Globe2 className="h-3.5 w-3.5" />
            English · USD
            <ChevronDown className="h-3 w-3" />
          </span>

          {variant === 'login' ? (
            <>
              <Link
                to="/signup"
                className="hidden cursor-pointer rounded-md px-3 py-2 text-[13.5px] font-semibold text-[#33507A] transition hover:text-[#1B2E4B] sm:block"
              >
                Register
              </Link>
              <Link
                to="/signup"
                className="cursor-pointer rounded-md px-4 py-2 text-[13.5px] font-bold text-white transition hover:brightness-95 active:translate-y-[1px]"
                style={{ background: PRIMARY }}
              >
                Sign up free
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/"
                className="hidden cursor-pointer rounded-md px-3 py-2 text-[13.5px] font-semibold text-[#33507A] transition hover:text-[#1B2E4B] sm:block"
              >
                Log in
              </Link>
              <Link
                to="/"
                className="cursor-pointer rounded-md px-4 py-2 text-[13.5px] font-bold text-white transition hover:brightness-95 active:translate-y-[1px]"
                style={{ background: PRIMARY }}
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
