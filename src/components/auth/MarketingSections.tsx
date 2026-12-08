import { Link } from 'react-router-dom'
import {
  ArrowRight, BookOpen, Boxes, Check, Globe2, Headphones, PackageCheck,
  Search, ShieldCheck, Sparkles, Store, Truck, Users,
} from 'lucide-react'
import { PRIMARY } from '../../data/authUi'

const STORES = ['Shopify', 'WooCommerce', 'Amazon', 'eBay', 'Etsy', 'TikTok Shop', 'Flipkart']

const STATS = [
  { value: '1M+', label: 'Products ready to list' },
  { value: '10+', label: 'Global warehouses' },
  { value: '1.5M+', label: 'Stores powered' },
  { value: '120+', label: 'Partner couriers' },
]

const REASONS = [
  {
    Icon: Search,
    title: 'Vetted supplier network',
    copy: 'Every factory passes a five-point verification before it can quote you: licence, sample, quality, capacity and response time.',
  },
  {
    Icon: ShieldCheck,
    title: 'Blind-safe fulfilment',
    copy: 'Neutral cartons, no supplier invoice, no logo tape and no promo insert. Your buyer only ever sees your brand.',
  },
  {
    Icon: PackageCheck,
    title: 'Landed cost before you list',
    copy: 'Product, shipping, fees and duties are calculated together, so the margin you see is the margin you keep.',
  },
  {
    Icon: Sparkles,
    title: 'AI policy sanitizer',
    copy: 'Restricted keywords, supplier watermarks and third-party brand names are stripped before a listing goes live.',
  },
  {
    Icon: Truck,
    title: 'Live carrier tracking',
    copy: 'Scans from 120+ couriers stream into your dashboard — no supplier screenshots, no guessing where a parcel is.',
  },
  {
    Icon: Store,
    title: 'One workspace',
    copy: 'Sourcing, orders, disputes and payouts live together, so you never reconcile spreadsheets by hand again.',
  },
]

const CATEGORIES = [
  'Home & kitchen', 'Fashion', 'Beauty & care', 'Consumer electronics',
  'Pet supplies', 'Sports & outdoor', 'Baby & kids', 'Auto accessories',
  'Office & stationery', 'Garden & tools',
]

const STEPS = [
  {
    title: 'Create your account',
    copy: 'Free plan, no card required. Your workspace opens the moment you sign in.',
  },
  {
    title: 'Source or import',
    copy: 'Search 1M+ products, compare landed cost and supplier ratings, then push the winner to your store.',
  },
  {
    title: 'Fulfil from the nearest hub',
    copy: 'Orders route to 10+ warehouses; parcels leave blind-safe with tracking already attached.',
  },
  {
    title: 'Track, dispute, scale',
    copy: 'Live scans, evidence-based disputes and payout history keep every order accountable.',
  },
]

const HELP = [
  {
    Icon: Headphones,
    title: 'Help center',
    copy: 'Step-by-step guides for sourcing, shipping and payouts, written for people who have never imported before.',
  },
  {
    Icon: BookOpen,
    title: 'Sourcing playbooks',
    copy: 'Niche research, landed-cost maths and listing compliance, updated as marketplace rules change.',
  },
  {
    Icon: Users,
    title: 'Supplier onboarding',
    copy: 'Bring your own factory or agent, or let us introduce verified suppliers for your category.',
  },
]

const FAQS = [
  {
    q: 'What does SafeDropship actually do?',
    a: 'It connects your store to vetted suppliers and fulfilment centres: you source a product, we route the order to the closest warehouse and ship it blind-safe with live tracking.',
  },
  {
    q: 'How much does an account cost?',
    a: 'Joining is free. You pay for products and shipping when you order, and paid plans only add automation such as bulk imports and multi-store routing.',
  },
  {
    q: 'Can I use my own supplier?',
    a: 'Yes. Add a supplier you already work with, or ask us to introduce one from the verified network for your category.',
  },
  {
    q: 'How does blind shipping work?',
    a: 'Every outgoing parcel uses a neutral carton with your label. Supplier invoices, branded tape and promo inserts are removed before dispatch, and the packing check is recorded on the order.',
  },
  {
    q: 'Which stores can I connect?',
    a: 'Shopify, WooCommerce, Amazon, eBay, Etsy, TikTok Shop and Flipkart. Inventory and tracking sync both ways, so stock never oversells.',
  },
]

/**
 * Everything below the sign-in card. CJdropshipping's login page keeps selling
 * while it asks for a password, so this page does the same: proof, product
 * breadth, the fulfilment promise, integrations, support and answers — a long
 * scroll before the footer.
 */
export default function MarketingSections() {
  return (
    <>
      {/* ---- Store logos ---- */}
      <section className="border-y border-[#EFF1F4] bg-white">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-4 px-5 py-7 sm:px-6 lg:flex-row lg:justify-between">
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#8A9099]">
            Powering 1,500,000+ stores on
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-[15px] font-bold text-[#9AA1AB]">
            {STORES.map(store => <span key={store}>{store}</span>)}
          </div>
        </div>
      </section>

      {/* ---- Numbers ---- */}
      <section id="network" className="bg-white">
        <div className="mx-auto grid max-w-[1200px] grid-cols-2 gap-6 px-5 py-10 sm:px-6 lg:grid-cols-4 lg:py-12">
          {STATS.map(stat => (
            <div key={stat.label} className="text-center lg:text-left">
              <div className="text-[30px] font-extrabold leading-none tracking-tight lg:text-[34px]" style={{ color: PRIMARY }}>
                {stat.value}
              </div>
              <div className="mt-2 text-[12.5px] text-[#6B7280]">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ---- Why ---- */}
      <section id="why" className="bg-[#F7F8FA] py-14 lg:py-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
          <div className="max-w-[620px]">
            <p className="text-[12px] font-bold uppercase tracking-[0.18em]" style={{ color: PRIMARY }}>
              Why SafeDropship
            </p>
            <h2 className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight text-[#12161C] lg:text-[32px]">
              Everything a dropshipper needs, without the parts that leak money.
            </h2>
            <p className="mt-3 text-[14px] leading-relaxed text-[#5B6472]">
              Sourcing, quality checks, blind-safe packing and tracking are one flow — not five
              tools and a spreadsheet.
            </p>
          </div>

          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {REASONS.map(({ Icon, title, copy }) => (
              <div key={title} className="rounded-xl border border-[#E6E9EE] bg-white p-5 transition hover:border-[#F6C3AE] hover:shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: '#FFF1EA' }}>
                  <Icon className="h-5 w-5" style={{ color: PRIMARY }} />
                </span>
                <h3 className="mt-4 text-[15px] font-bold text-[#12161C]">{title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#5B6472]">{copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---- Catalogue breadth ---- */}
      <section id="products" className="bg-white py-14 lg:py-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-[560px]">
              <p className="text-[12px] font-bold uppercase tracking-[0.18em]" style={{ color: PRIMARY }}>
                The catalogue
              </p>
              <h2 className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight text-[#12161C] lg:text-[32px]">
                A million products, already priced for resale.
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-[#5B6472]">
                Browse categories that are proven to sell, with stock held in the warehouse nearest
                your buyer.
              </p>
            </div>
            <Link
              to="/signup"
              className="inline-flex w-fit cursor-pointer items-center gap-2 text-[13.5px] font-bold"
              style={{ color: PRIMARY }}
            >
              Create an account to browse
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {CATEGORIES.map(category => (
              <div
                key={category}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#E6E9EE] px-3.5 py-3 text-[13px] font-semibold text-[#374151] transition hover:border-[#F6C3AE] hover:bg-[#FFF9F6]"
              >
                <Boxes className="h-4 w-4 shrink-0 text-[#9AA1AB]" />
                {category}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---- How it works ---- */}
      <section id="fulfillment" className="bg-[#F7F8FA] py-14 lg:py-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
          <p className="text-[12px] font-bold uppercase tracking-[0.18em]" style={{ color: PRIMARY }}>
            How it works
          </p>
          <h2 className="mt-2 max-w-[640px] text-[26px] font-extrabold leading-tight tracking-tight text-[#12161C] lg:text-[32px]">
            From a signed-out visitor to a shipped order in four steps.
          </h2>

          <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <div key={step.title} className="relative rounded-xl border border-[#E6E9EE] bg-white p-5">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-extrabold text-white"
                  style={{ background: PRIMARY }}
                >
                  {index + 1}
                </span>
                <h3 className="mt-4 text-[15px] font-bold text-[#12161C]">{step.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#5B6472]">{step.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---- Blind shipping promise ---- */}
      <section id="blind" className="bg-white py-14 lg:py-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
          <div className="grid gap-8 rounded-2xl bg-[#0B1D3A] p-7 text-white lg:grid-cols-[1.15fr_.85fr] lg:p-10">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11.5px] font-semibold">
                <Globe2 className="h-3.5 w-3.5" />
                Blind-safe by default
              </span>
              <h2 className="mt-4 text-[26px] font-extrabold leading-tight tracking-tight lg:text-[32px]">
                Your buyer never learns where the parcel came from.
              </h2>
              <p className="mt-3 max-w-[520px] text-[14px] leading-relaxed text-white/70">
                Every order leaves a SafeDropship facility with your label and nothing else. The
                packing check is logged, so a leaked invoice is evidence you can act on — not a
                review you have to argue with.
              </p>
              <Link
                to="/signup"
                className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-md px-5 py-3 text-[13.5px] font-bold text-white transition hover:brightness-95 active:translate-y-[1px]"
                style={{ background: PRIMARY }}
              >
                Start free
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <ul className="space-y-3 self-center">
              {[
                'Neutral carton, no supplier branding',
                'No invoice, price sheet or promo insert',
                'Quality check photo before dispatch',
                'Tracking gated behind real carrier scans',
              ].map(item => (
                <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-white/85">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: '#7DD3A0' }} />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ---- Store connections ---- */}
      <section id="stores" className="bg-[#F7F8FA] py-14 lg:py-16">
        <div className="mx-auto grid max-w-[1200px] items-center gap-10 px-5 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="text-[12px] font-bold uppercase tracking-[0.18em]" style={{ color: PRIMARY }}>
              Store connections
            </p>
            <h2 className="mt-2 text-[26px] font-extrabold leading-tight tracking-tight text-[#12161C] lg:text-[32px]">
              Plug in the store you already run.
            </h2>
            <p className="mt-3 max-w-[480px] text-[14px] leading-relaxed text-[#5B6472]">
              Connect once and product data, inventory and tracking stay in sync both ways. Stock
              that sells elsewhere is pulled from the listing before it oversells.
            </p>
            <ul className="mt-5 space-y-2.5">
              {[
                'Real-time inventory sync across channels',
                'Order automation without a plugin per store',
                'Tracking written back the moment a carrier scans',
              ].map(item => (
                <li key={item} className="flex items-start gap-2.5 text-[13.5px] text-[#374151]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" style={{ color: PRIMARY }} />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {STORES.map(store => (
              <div
                key={store}
                className="flex h-[74px] items-center justify-center rounded-xl border border-[#E6E9EE] bg-white text-[13.5px] font-bold text-[#4B5563]"
              >
                {store}
              </div>
            ))}
            <div className="flex h-[74px] items-center justify-center rounded-xl border border-dashed border-[#D9DDE3] text-[13px] font-semibold text-[#8A9099]">
              Custom API
            </div>
          </div>
        </div>
      </section>

      {/* ---- Support ---- */}
      <section id="support" className="bg-white py-14 lg:py-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
          <h2 className="max-w-[640px] text-[26px] font-extrabold leading-tight tracking-tight text-[#12161C] lg:text-[32px]">
            Get the support you deserve for your business.
          </h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-3">
            {HELP.map(({ Icon, title, copy }) => (
              <div key={title} className="rounded-xl border border-[#E6E9EE] bg-white p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F1F5FB]">
                  <Icon className="h-5 w-5 text-[#33507A]" />
                </span>
                <h3 className="mt-4 text-[15px] font-bold text-[#12161C]">{title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-[#5B6472]">{copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---- FAQ ---- */}
      <section id="faq" className="bg-[#F7F8FA] py-14 lg:py-16">
        <div className="mx-auto max-w-[900px] px-5 sm:px-6">
          <h2 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#12161C] lg:text-[32px]">
            Frequently asked questions
          </h2>
          <div className="mt-7 divide-y divide-[#E6E9EE] overflow-hidden rounded-xl border border-[#E6E9EE] bg-white">
            {FAQS.map(item => (
              <details key={item.q} className="group px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[14px] font-semibold text-[#12161C]">
                  {item.q}
                  <span className="text-[18px] leading-none text-[#9AA1AB] transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2.5 max-w-[760px] text-[13px] leading-relaxed text-[#5B6472]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---- Closing call to action ---- */}
      <section className="bg-white pb-14 pt-4 lg:pb-16">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-6">
          <div
            className="flex flex-col items-start justify-between gap-5 rounded-2xl px-7 py-9 text-white lg:flex-row lg:items-center lg:px-10"
            style={{ background: `linear-gradient(115deg, ${PRIMARY} 0%, #C93A0F 100%)` }}
          >
            <div>
              <h2 className="text-[24px] font-extrabold leading-tight tracking-tight lg:text-[30px]">
                Start sourcing in minutes.
              </h2>
              <p className="mt-2 max-w-[520px] text-[13.5px] text-white/85">
                Free plan, no card, no setup fee. Sign in and your workspace is ready with the
                catalogue, suppliers and warehouses already wired up.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/signup"
                className="cursor-pointer rounded-md bg-white px-5 py-3 text-[13.5px] font-bold text-[#12161C] transition hover:bg-white/90 active:translate-y-[1px]"
              >
                Create free account
              </Link>
              <Link
                to="/login"
                className="cursor-pointer rounded-md border border-white/50 px-5 py-3 text-[13.5px] font-bold text-white transition hover:bg-white/10 active:translate-y-[1px]"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
