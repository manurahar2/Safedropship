import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight, CheckCircle2, ChevronDown, Factory, Globe, LayoutDashboard, Menu,
  Search, Shield, ShieldCheck, Sparkles, Users, X, Cloud, MapPin,
} from 'lucide-react'
import AuthModal from '../components/AuthModal'
import LegalModal from '../components/LegalModal'
import { LEGAL_LINKS } from '../data/legalLinks'
import OfferRibbon from '../components/OfferRibbon'
import HeroConsole from '../components/HeroConsole'
import ReviewsSection from '../components/ReviewsSection'
import UltraPremiumHero from '../components/UltraPremiumHero'
import { AUTH_CHANGED_EVENT, readSession } from '../data/authService'
import CatalogGrid from '../components/CatalogGrid'
import BackdropVideo from '../components/BackdropVideo'
import { useLiteAttribute } from '../premium/network'
import MOQFilter, { type MoqMode } from '../components/MOQFilter'
import { allowsSinglePiece, isBulkSupplier } from '../data/productMedia'
import { RoutePill, ShipFromToBar } from '../components/ShippingProvider'
import { categories, showcaseProducts } from '../data/marketplace'
import { categoryIcons } from '../components/categoryIcons'
import type { Role } from '../data/apiService'
import { PLANS } from '../data/planService'

const faqs = [
  { q: 'How does SafeDropship protect my Amazon / eBay / Flipkart seller account?', a: 'Every outgoing order carries a mandatory blind-shipping lock (no supplier logos, invoices or promo inserts), tracking numbers are gated behind live carrier scans, and listings auto-pause when supplier stock drops below 5 units. AI sanitization strips restricted keywords and watermarks before any listing goes live.' },
  { q: 'Do foreign supplier listings arrive in English?', a: 'Yes. Products imported from 1688, Taobao, Tmall, Gmarket, Coupang, Qoo10 and Rakuten are translated automatically into clean English — titles, descriptions and variant labels — with the original source kept only for your review. Buyers never see the source language.' },
  { q: 'How does Amazon FBA prep work?', a: 'Source directly from verified factories and ship to Amazon FBA warehouses with FNSKU barcode labelling, poly-bagging and carton prep handled by our partner prep centres — factory-to-FBA with zero inventory on your side.' },
  { q: 'When and how are suppliers paid?', a: 'Suppliers are paid through escrow protection after verified delivery and tracking confirmation, protecting both sides against fraudulent or disputed orders.' },
  { q: 'Which shipping lanes are supported?', a: 'We quote DHL, FedEx, UPS, our own blind-safe express line, YunExpress/4PX, SF/Yanwen, local postal carriers and Aramex/EMS across 14 origin and destination countries, with exact transit windows and weight/volume-based pricing.' },
  { q: 'Is there a free plan?', a: 'Yes — the Free plan is $0 forever with 1 connected store, 25 products and 10 orders a month, plus the blind-shipping lock and tracking gatekeeper. Upgrade to Basic, Premium, Ultra Premium or Enterprise only when you outgrow those limits.' },
]

export default function Landing() {
  const navigate = useNavigate()
  /* A metered or 2G/3G link gets the gradient instead of the video and the marquee. */
  useLiteAttribute()
  const [searchParams] = useSearchParams()
  const requestedNext = searchParams.get('next')
  const nextPath = requestedNext?.startsWith('/') ? requestedNext : '/dashboard'
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signedIn, setSignedIn] = useState(() => Boolean(readSession()))
  const [authModal, setAuthModal] = useState<{ role: Role; mode: 'signin' | 'signup' } | null>(null)
  const [legalKind, setLegalKind] = useState<string | null>(null)
  const openAuth = (role: Role, mode: 'signin' | 'signup') => setAuthModal({ role, mode })
  const enterWorkspace = () => { if (signedIn) navigate('/dashboard'); else openAuth('seller', 'signin') }
  useEffect(() => {
    const sync = () => setSignedIn(Boolean(readSession()))
    window.addEventListener(AUTH_CHANGED_EVENT, sync)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, sync)
  }, [])
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [featureTab, setFeatureTab] = useState(0)
  const [category, setCategory] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [moqMode, setMoqMode] = useState<MoqMode>(() => {
    try { const v = window.localStorage.getItem('safedropship.moqMode.landing'); if (v === 'all' || v === 'single' || v === 'bulk') return v as MoqMode } catch { /* ignore */ }
    return 'all'
  })
  useEffect(() => { try { window.localStorage.setItem('safedropship.moqMode.landing', moqMode) } catch { /* ignore */ } }, [moqMode])

  const [dailyOrders, setDailyOrders] = useState(50)
  const [avgPrice, setAvgPrice] = useState(35)
  const [margin, setMargin] = useState(30)
  const monthlyProfit = Math.round(dailyOrders * avgPrice * (margin / 100) * 30)
  const hoursSaved = Math.round(dailyOrders * 0.6 * 30)
  const [yearly, setYearly] = useState(false)

  const items = useMemo(() => {
    const term = query.trim().toLowerCase()
    return showcaseProducts.filter(product =>
      (!category || product.categorySlug === category) &&
      (!term || product.name.toLowerCase().includes(term) || product.category.toLowerCase().includes(term) || product.hub.toLowerCase().includes(term)) &&
      (moqMode === 'all' || (moqMode === 'single' ? allowsSinglePiece(product.id) : isBulkSupplier(product.id))),
    )
  }, [category, query, moqMode])

  const pickCategory = (slug: string) => {
    setCategory(slug)
    window.setTimeout(() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 40)
  }

  const featureTabs = [
    { title: 'Dropshipping Automation', items: [
      { h: 'Bulk 1-Click Orders', d: 'Place hundreds of supplier orders in a single click across AliExpress, CJ, Alibaba and 1688.' },
      { h: 'Variant & Bundle Mapping', d: 'Map complex variants, bundles and buy-one-get-one offers automatically across all channels.' },
      { h: 'Automated Pricing Rules', d: 'Dynamic pricing with margin protection across every connected store.' },
      { h: 'Supplier Optimizer', d: 'Auto-route each order to the best-priced, fastest-shipping supplier.' },
    ]},
    { title: 'Global Sourcing', items: [
      { h: '300-SKU Curated Catalog', d: '14 categories across China, India, Korea, Japan, US and UK hubs, filtered by lane and demand.' },
      { h: 'Factory Discovery', d: '12,000 verified factories with MOQ tiers, lead times and blind-packaging audits.' },
      { h: 'ODM / Private Label', d: 'Request custom branding, packaging and manufacturing quotes in one thread.' },
      { h: 'Escrow Protection', d: 'Buyer and supplier escrow on every B2B order, released only on verified delivery.' },
    ]},
    { title: 'Compliance & Translation', items: [
      { h: 'English-Only Workspace', d: 'Chinese, Korean and Japanese listings translated into clean English before publish.' },
      { h: 'Dual-Language Blind Lock', d: 'Zero-invoice / no-logo instructions sent in the supplier’s native language and English.' },
      { h: 'Valid-Tracking Gatekeeper', d: 'Fake or unverified tracking is blocked until a live carrier scan confirms.' },
      { h: 'AI Policy Sanitizer', d: 'Restricted keywords, watermarks and third-party brands stripped automatically.' },
    ]},
    { title: 'FBA & 3PL', items: [
      { h: 'Factory-to-FBA', d: 'Ship directly from the factory to any Amazon FBA warehouse worldwide.' },
      { h: 'FNSKU & Carton Prep', d: 'Barcode labelling, poly-bagging and carton compliance at our prep hubs.' },
      { h: 'Blind Re-Packaging', d: 'Neutral cartons, logo-free tape and zero invoices on every parcel.' },
      { h: 'Inventory Visibility', d: 'Track FBA shipments and restock alerts in the same dashboard.' },
    ]},
  ]

  const shieldItems = [
    { h: 'Strict Blind-Shipping Enforcement', d: 'Mandatory "No Supplier Logo / No Invoice / No Promo Insert" compliance lock on every outgoing order.' },
    { h: 'Valid-Tracking Gatekeeper', d: 'Blocks fake or unverified tracking numbers until live carrier scan confirmation.' },
    { h: 'Zero-Cancellation Stock Buffer', d: 'Auto-pauses listings when supplier inventory drops below 5 units.' },
    { h: 'AI Policy & Trademark Sanitizer', d: 'Strips restricted keywords, supplier watermarks and third-party brand names before listing.' },
    { h: 'Buyer & Supplier Escrow', d: 'Escrow on B2B and dropship orders protects both sides against fraud.' },
    { h: 'Dual-Language Order Lock', d: 'Chinese, Korean and Japanese suppliers receive the same no-invoice instruction they must confirm.' },
  ]

  const scrollToSection = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  /* Footer links go somewhere real: the catalogue, the compliance section, the
     workspace view they name, or the plan screen. */
  const footerColumns = [
    { h: 'Marketplace', links: [
      { label: 'All 14 categories', action: () => scrollToSection('catalog') },
      { label: 'Featured products', action: () => scrollToSection('catalog') },
      { label: 'Profit calculator', action: () => scrollToSection('roi') },
      { label: 'Customer reviews', action: () => scrollToSection('reviews') },
    ] },
    { h: 'Workspace', links: [
      { label: 'My Products', action: () => navigate('/dashboard?v=my-products') },
      { label: 'Cart', action: () => navigate('/dashboard?v=cart') },
      { label: 'Orders', action: () => navigate('/dashboard?v=orders') },
      { label: 'Wallet', action: () => navigate('/dashboard?v=wallet') },
    ] },
    { h: 'Compliance', links: [
      { label: 'Blind Shipping', action: () => scrollToSection('shield') },
      { label: 'Dual-Language Lock', action: () => scrollToSection('shield') },
      { label: 'Tracking Gatekeeper', action: () => scrollToSection('shield') },
      { label: 'Stock Buffer', action: () => scrollToSection('shield') },
    ] },
    { h: 'Platform', links: [
      { label: 'Pricing', action: () => (signedIn ? navigate('/subscribe') : scrollToSection('pricing')) },
      { label: 'Supplier portal', action: () => scrollToSection('features') },
      { label: 'Apps & extensions', action: () => navigate('/apps') },
      { label: 'Resources & FAQ', action: () => scrollToSection('faq') },
    ] },
  ]

  const navLinks = [
    { label: 'Marketplace', action: () => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' }) },
    { label: 'Sourcing', action: () => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }) },
    { label: 'Compliance', action: () => document.getElementById('shield')?.scrollIntoView({ behavior: 'smooth' }) },
    { label: 'Reviews', action: () => document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth' }) },
    { label: 'Pricing', action: () => document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' }) },
  ]

  return (
    <div className="relative min-h-screen text-white">
      <BackdropVideo tone="dark" variant="login" />
      {authModal && <AuthModal initialRole={authModal.role} initialMode={authModal.mode} nextPath={nextPath} onClose={() => setAuthModal(null)} />}
      <LegalModal kind={legalKind as any} onClose={() => setLegalKind(null)} />
      <OfferRibbon />

      <header className="sticky top-0 z-50 backdrop-blur-xl bg-navy-900/85 border-b border-glassborder">
        <div className="max-w-[1400px] mx-auto px-4 lg:px-6 h-16 flex items-center gap-4">
          <button onClick={() => navigate('/')} className="flex items-center gap-2 shrink-0">
            <div className="w-9 h-9 rounded-lg maroon-btn flex items-center justify-center">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-lg hidden sm:block">SafeDropship</span>
          </button>
          <nav className="hidden lg:flex items-center gap-5 text-sm">
            {navLinks.map(link => (
              <button key={link.label} onClick={link.action} className="text-slate-200 hover:text-white transition">{link.label}</button>
            ))}
          </nav>
          <div className="hidden xl:flex flex-1 max-w-sm items-center gap-2 px-3 py-2 rounded-lg bg-navy-800/80 border border-glassborder">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Search 300 products, categories or hubs…"
              className="flex-1 bg-transparent text-xs outline-none placeholder-slate-500"
            />
            {query && <button onClick={() => setQuery('')} aria-label="Clear search"><X className="w-3.5 h-3.5 text-slate-400" /></button>}
          </div>
          <div className="ml-auto flex items-center gap-2.5">
            <RoutePill />
            <button onClick={enterWorkspace} className="hidden sm:flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border border-glassborder hover:bg-white/5">
              <LayoutDashboard className="w-3.5 h-3.5" /> Workspace
            </button>
            <button onClick={() => openAuth('seller', 'signin')} className="hidden md:block text-sm text-slate-200 hover:text-white">Log in</button>
            <button onClick={() => openAuth('seller', 'signup')} className="maroon-btn text-white text-sm font-semibold px-4 py-2.5 rounded-lg">Start Free</button>
            <button className="lg:hidden p-2" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Menu"><Menu className="w-5 h-5" /></button>
          </div>
        </div>
        {mobileOpen && (
          <div className="lg:hidden px-4 pb-4 space-y-2 border-t border-glassborder pt-3">
            {navLinks.map(link => (
              <button key={link.label} onClick={() => { link.action(); setMobileOpen(false) }} className="block w-full text-left text-sm text-slate-200 py-1">{link.label}</button>
            ))}
            <button onClick={() => { setMobileOpen(false); enterWorkspace() }} className="block w-full text-left text-sm text-maroon-500 py-1 font-semibold">Open workspace →</button>
          </div>
        )}
      </header>

      <main className="max-w-[1400px] mx-auto px-4 lg:px-6 py-5 space-y-5">
        <UltraPremiumHero
          variant="landing"
          onStart={() => openAuth('seller', 'signup')}
          onExplore={() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        />

        <ShipFromToBar />

        <HeroConsole onPickCategory={pickCategory} />

        <section id="catalog" className="pt-2 scroll-mt-20">
          <div className="mb-3">
            <MOQFilter value={moqMode} onChange={setMoqMode} />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-3 mb-2">
            <button
              onClick={() => setCategory(null)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${!category ? 'bg-maroon-700/30 border-maroon-600/60 text-maroon-500' : 'border-glassborder text-slate-300 hover:text-white'}`}
            >
              All 14 categories
            </button>
            {categories.map(node => {
              const Icon = categoryIcons[node.slug]
              return (
                <button
                  key={node.slug}
                  onClick={() => setCategory(node.slug)}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${category === node.slug ? 'bg-maroon-700/30 border-maroon-600/60 text-maroon-500' : 'border-glassborder text-slate-300 hover:text-white'}`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />} {node.name}
                </button>
              )
            })}
          </div>
          <CatalogGrid
            items={items}
            activeCategory={category}
            onClearCategory={() => setCategory(null)}
            onOpen={id => navigate(`/dashboard/product/${id}`)}
            emptyHint="No products match that search across the 300-SKU catalog — try another keyword or category."
          />
        </section>
      </main>

      {/* ROI calculator */}
      <section id="roi" className="py-16 max-w-[1400px] mx-auto px-4 lg:px-6 scroll-mt-20">
        <div className="text-center mb-8">
          <h2 className="text-3xl lg:text-4xl font-extrabold">Live Profit & ROI Calculator</h2>
          <p className="text-slate-400 mt-3">See what SafeDropship automates for you — adjust the sliders.</p>
        </div>
        <div className="glass-card rounded-2xl p-6 lg:p-8 grid lg:grid-cols-2 gap-8">
          <div className="space-y-6">
            {[
              { label: 'Daily Orders', val: dailyOrders, set: setDailyOrders, min: 1, max: 500 },
              { label: 'Average Product Price ($)', val: avgPrice, set: setAvgPrice, min: 5, max: 200 },
              { label: 'Target Profit Margin (%)', val: margin, set: setMargin, min: 5, max: 80 },
            ].map(slider => (
              <div key={slider.label}>
                <div className="flex justify-between text-sm mb-2"><span>{slider.label}</span><span className="font-bold text-maroon-500">{slider.val}</span></div>
                <input type="range" min={slider.min} max={slider.max} value={slider.val} onChange={event => slider.set(Number(event.target.value))} className="w-full accent-maroon-600" />
              </div>
            ))}
          </div>
          <div className="grid gap-4">
            <div className="bg-navy-900/60 rounded-xl p-5">
              <div className="text-xs text-slate-400 uppercase">Monthly Net Profit</div>
              <div className="text-4xl font-extrabold text-emerald-400 mt-2">${monthlyProfit.toLocaleString()}</div>
            </div>
            <div className="bg-navy-900/60 rounded-xl p-5">
              <div className="text-xs text-slate-400 uppercase">Hours Saved via 24/7 Autopilot</div>
              <div className="text-4xl font-extrabold text-slateblue-500 mt-2">{hoursSaved.toLocaleString()} hrs</div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature explorer */}
      <section id="features" className="py-16 bg-navy-950/40 scroll-mt-20">
        <div className="max-w-[1400px] mx-auto px-4 lg:px-6">
          <div className="text-center mb-8">
            <h2 className="text-3xl lg:text-4xl font-extrabold">All-in-One Feature Suite</h2>
            <p className="text-slate-400 mt-3">Sourcing, translation, compliance, analytics and FBA — one workspace.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 mb-8">
            {featureTabs.map((tab, index) => (
              <button key={tab.title} onClick={() => setFeatureTab(index)}
                className={`px-5 py-2.5 rounded-lg text-sm font-semibold transition ${featureTab === index ? 'maroon-btn text-white' : 'bg-navy-800 border border-glassborder text-slate-200 hover:text-white'}`}>
                {tab.title}
              </button>
            ))}
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            {featureTabs[featureTab].items.map(item => (
              <div key={item.h} className="glass-card rounded-xl p-5">
                <div className="font-semibold mb-2">{item.h}</div>
                <div className="text-sm text-slate-400">{item.d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Shield */}
      <section id="shield" className="py-16 max-w-[1400px] mx-auto px-4 lg:px-6 scroll-mt-20">
        <div className="text-center mb-8">
          <h2 className="text-3xl lg:text-4xl font-extrabold">The SafeDropship Shield — 100% Account Safety</h2>
          <p className="text-slate-400 mt-3">How we protect seller and supplier accounts on every order.</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shieldItems.map(s => (
            <div key={s.h} className="glass-card rounded-xl p-5 border border-maroon-600/30">
              <ShieldCheck className="w-6 h-6 text-emerald-400 mb-3" />
              <div className="font-semibold mb-2">{s.h}</div>
              <div className="text-sm text-slate-400">{s.d}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Verification + cloud */}
      <section className="py-16 bg-navy-950/40">
        <div className="max-w-[1400px] mx-auto px-4 lg:px-6 grid lg:grid-cols-2 gap-8">
          <div className="glass-card rounded-2xl p-6">
            <ShieldCheck className="w-8 h-8 text-emerald-400 mb-4" />
            <h3 className="text-2xl font-bold mb-3">5-Point Supplier Verification</h3>
            <ul className="space-y-2 text-sm text-slate-300">
              {['Blind packaging audit', 'Zero-invoice enforcement', 'Tracked fast shipping', 'Transparent all-in rates', 'Full transit damage responsibility'].map(step => (
                <li key={step} className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400" />{step}</li>
              ))}
            </ul>
          </div>
          <div className="grid gap-4">
            <div className="glass-card rounded-2xl p-6">
              <Cloud className="w-7 h-7 text-slateblue-500 mb-3" />
              <h3 className="text-xl font-bold mb-2">24/7 Cloud Autopilot</h3>
              <p className="text-sm text-slate-400">Stock, price, orders and tracking sync continuously across every channel — even when your laptop is off.</p>
            </div>
            <div className="glass-card rounded-2xl p-6">
              <Globe className="w-7 h-7 text-maroon-500 mb-3" />
              <h3 className="text-xl font-bold mb-2">Native Importer, Zero Redirects</h3>
              <p className="text-sm text-slate-400">Import from 1688, Taobao, Tmall, Gmarket, Coupang, Qoo10, Rakuten, AliExpress, Alibaba, CJ and IndiaMART — every card opens a SafeDropship intelligence page.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Dual role */}
      <section className="py-16 max-w-[1400px] mx-auto px-4 lg:px-6">
        <div className="text-center mb-8">
          <h2 className="text-3xl lg:text-4xl font-extrabold">Built for Both Sides of the Supply Chain</h2>
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="glass-card rounded-2xl p-6 border border-slateblue-500/40">
            <Users className="w-8 h-8 text-slateblue-500 mb-4" />
            <h3 className="text-2xl font-bold mb-2">For Dropshippers & Sellers</h3>
            <p className="text-slate-400">Scale globally without inventory. Automate orders, prices and tracking across every channel with 100% account protection.</p>
          </div>
          <div className="glass-card rounded-2xl p-6 border border-maroon-600/40">
            <Factory className="w-8 h-8 text-maroon-500 mb-4" />
            <h3 className="text-2xl font-bold mb-2">For Manufacturers & Suppliers</h3>
            <p className="text-slate-400">List your catalog to receive thousands of daily B2B and dropship orders with escrow protection and dual-language confirmation.</p>
          </div>
        </div>
      </section>

      {/* Comparison */}
      <section className="py-16 bg-navy-950/40">
        <div className="max-w-5xl mx-auto px-4 lg:px-6">
          <div className="text-center mb-8">
            <h2 className="text-3xl lg:text-4xl font-extrabold">SafeDropship vs. Traditional Tools</h2>
          </div>
          <div className="glass-card rounded-2xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-navy-900/60">
                  <th className="text-left p-4">Capability</th>
                  <th className="p-4 text-maroon-500">SafeDropship</th>
                  <th className="p-4 text-slate-400">Standard DSers</th>
                  <th className="p-4 text-slate-400">Manual</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['300-SKU global catalog', '✅', '✅', '❌'],
                  ['Dual-language blind lock', '✅', '❌', '❌'],
                  ['Auto Chinese/Korean/Japanese → English', '✅', 'Partial', '❌'],
                  ['Amazon FBA prep', '✅', '❌', '❌'],
                  ['Revenue matrix 1D–20Y', '✅', '❌', '❌'],
                ].map(row => (
                  <tr key={row[0]} className="border-t border-glassborder">
                    <td className="p-4">{row[0]}</td>
                    <td className="p-4 text-center text-emerald-400 font-bold">{row[1]}</td>
                    <td className="p-4 text-center text-slate-400">{row[2]}</td>
                    <td className="p-4 text-center text-slate-400">{row[3]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <ReviewsSection onSignIn={() => openAuth('seller', 'signin')} />

      {/* Pricing */}
      <section id="pricing" className="py-16 max-w-[1400px] mx-auto px-4 lg:px-6 scroll-mt-20">
        <div className="text-center mb-8">
          <h2 className="text-3xl lg:text-4xl font-extrabold">Transparent Pricing Plans</h2>
          <div className="mt-5 inline-flex items-center gap-2 p-1 rounded-lg bg-navy-800 border border-glassborder">
            <button onClick={() => setYearly(false)} className={`px-4 py-1.5 rounded-md text-sm font-semibold ${!yearly ? 'bg-maroon-700/30 text-maroon-500' : 'text-slate-300'}`}>Monthly</button>
            <button onClick={() => setYearly(true)} className={`px-4 py-1.5 rounded-md text-sm font-semibold ${yearly ? 'bg-maroon-700/30 text-maroon-500' : 'text-slate-300'}`}>Yearly (Save 20%)</button>
          </div>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
          {PLANS.map(plan => {
            const popular = plan.id === 'premium'
            return (
              <div key={plan.id} className={`glass-card rounded-2xl p-6 flex flex-col ${popular ? 'border-2 border-maroon-600 shadow-xl shadow-maroon-600/20' : ''}`}>
                {popular && <div className="text-xs font-bold text-maroon-500 mb-2">MOST POPULAR</div>}
                <div className="text-xl font-bold">{plan.name}</div>
                <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">{plan.tagline}</div>
                <div className="mt-3">
                  <span className="text-4xl font-extrabold">${yearly ? plan.yearly : plan.price}</span>
                  <span className="text-slate-400 text-sm">/mo</span>
                </div>
                <ul className="mt-5 space-y-2 flex-1">
                  {plan.highlights.map(feature => (
                    <li key={feature} className="flex items-start gap-2 text-[12.5px] text-slate-300"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />{feature}</li>
                  ))}
                </ul>
                <button onClick={() => (signedIn ? navigate('/subscribe') : openAuth('seller', 'signup'))} className={`mt-6 w-full py-2.5 rounded-lg font-semibold text-sm transition ${popular ? 'maroon-btn text-white' : 'border border-glassborder hover:bg-white/5'}`}>
                  {plan.id === 'free' ? 'Start Free' : `Choose ${plan.name}`}
                </button>
              </div>
            )
          })}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16 bg-navy-950/40 scroll-mt-20">
        <div className="max-w-3xl mx-auto px-4 lg:px-6">
          <h2 className="text-3xl font-extrabold text-center mb-6">Frequently Asked Questions</h2>
          <div className="space-y-3">
            {faqs.map((faq, index) => (
              <div key={faq.q} className="glass-card rounded-xl overflow-hidden">
                <button onClick={() => setOpenFaq(openFaq === index ? null : index)} className="w-full flex items-center justify-between gap-3 p-4 text-left">
                  <span className="font-semibold text-sm">{faq.q}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition ${openFaq === index ? 'rotate-180' : ''}`} />
                </button>
                {openFaq === index && <div className="px-4 pb-4 text-sm text-slate-400">{faq.a}</div>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14">
        <div className="max-w-5xl mx-auto px-4 lg:px-6">
          <div className="rounded-2xl p-10 text-center bg-gradient-to-r from-maroon-700 to-slateblue-600">
            <h2 className="text-3xl lg:text-4xl font-extrabold">Start Your Account-Safe Global Empire Today</h2>
            <p className="text-white/80 mt-3">$0 monthly fee · free blind re-packaging on your first 50 orders.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button onClick={() => openAuth('seller', 'signup')} className="bg-white text-maroon-700 font-bold px-7 py-3.5 rounded-xl hover:bg-slate-100 transition">Start Free Forever</button>
              <button onClick={enterWorkspace} className="border border-white/50 text-white font-semibold px-7 py-3.5 rounded-xl hover:bg-white/10 transition flex items-center gap-2">
                <Sparkles className="w-4 h-4" /> {signedIn ? 'Open the dashboard' : 'I already have an account'}
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-glassborder bg-navy-950">
        <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-12 grid md:grid-cols-5 gap-8 text-sm">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg maroon-btn flex items-center justify-center"><Shield className="w-4 h-4 text-white" /></div>
              <span className="font-bold">SafeDropship</span>
            </div>
            <p className="text-slate-400 text-xs">Account-safe global dropshipping, B2B sourcing & FBA automation.</p>
            <div className="mt-3 text-xs text-emerald-400">All 24/7 cloud nodes operational</div>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500"><MapPin className="w-3 h-3" /> Shenzhen · Yiwu · Tiruppur · Seoul</div>
          </div>
          {footerColumns.map(column => (
            <div key={column.h}>
              <div className="font-semibold mb-3">{column.h}</div>
              <ul className="space-y-2 text-slate-400">
                {column.links.map(link => (
                  <li key={link.label}>
                    <button type="button" onClick={link.action} className="transition hover:text-white">{link.label}</button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-glassborder py-4 px-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
          {LEGAL_LINKS.map(link => (
            <button key={link.key} onClick={() => setLegalKind(link.key)} className="hover:text-white transition">{link.label}</button>
          ))}
        </div>
        <div className="border-t border-glassborder py-4 px-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>© 2026 SafeDropship. All rights reserved.</span>
          <button onClick={enterWorkspace} className="flex items-center gap-1 hover:text-white">Seller workspace <ArrowRight className="w-3 h-3" /></button>
        </div>
      </footer>
    </div>
  )
}
