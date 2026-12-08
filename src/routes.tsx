import { lazy, Suspense } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth from './components/RequireAuth'
import SubscriptionGate from './components/SubscriptionGate'

/* Every route is its own chunk: a phone on 3G opening /search downloads the
   results page and nothing else — not the landing page, the admin console or
   the supplier workspace. */
const LoginPage = lazy(() => import('./pages/LoginPage'))
const SignupPage = lazy(() => import('./pages/SignupPage'))
const Landing = lazy(() => import('./pages/Landing'))
const ProductIntelligence = lazy(() => import('./pages/ProductIntelligence'))
const AdminConsolePage = lazy(() => import('./pages/AdminConsolePage'))
const DiscoveryPage = lazy(() => import('./pages/DiscoveryPage'))
const AppMarketplacePage = lazy(() => import('./pages/AppMarketplacePage'))
const MyInstalledAppsPage = lazy(() => import('./pages/MyInstalledAppsPage'))
const PremiumApp = lazy(() => import('./premium/PremiumApp'))
const SearchPage = lazy(() => import('./pages/SearchPage'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const SubscribePage = lazy(() => import('./pages/SubscribePage'))
const AmazonConnectedPage = lazy(() => import('./pages/AmazonConnectedPage'))

/** Shown while a route chunk is still arriving — static, so a weak link is not
 *  asked to animate anything before the page exists. */
function BootSplash() {
  return (
    <div className="sd-boot" role="status" aria-live="polite">
      <div className="sd-boot-card">
        <span className="sd-boot-dot" />
        <span className="sd-boot-line" />
        <span className="sd-boot-line sd-boot-short" />
      </div>
      <span className="sd-boot-text">Opening SafeDropship…</span>
    </div>
  )
}

/** A mistyped address says so instead of silently landing on the home page.
 *  Direct loads are answered by public/404.html with a real 404; this covers a
 *  miss inside an already-loaded tab. */
function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-navy-900 px-6 text-center text-white">
      <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">404</p>
      <h1 className="text-2xl font-extrabold">This page does not exist</h1>
      <p className="max-w-md text-sm text-slate-400">
        The address you opened is not part of SafeDropship. It may have been renamed or removed.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link to="/" className="rounded-lg maroon-btn px-4 py-2.5 text-xs font-bold text-white">
          Back to home
        </Link>
        <Link to="/login" className="rounded-lg border border-glassborder px-4 py-2.5 text-xs font-bold text-white hover:bg-white/5">
          Sign in
        </Link>
      </div>
    </div>
  )
}

const discovery = (tab: 'high-demanding' | 'top-trending' | 'top-rated') => (
  <RequireAuth>
    <SubscriptionGate>
      <DiscoveryPage tab={tab} />
    </SubscriptionGate>
  </RequireAuth>
)

/* The landing page is public so a visitor can read the catalogue, the pricing
   and the compliance story before making an account. Everything that needs a
   session sits behind RequireAuth, and /login is the one door back in. */
export default function AppRoutes() {
  return (
    <Suspense fallback={<BootSplash />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        {/* The marketing page used to live behind auth at /welcome. */}
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        <Route path="/subscribe" element={<RequireAuth><SubscribePage /></RequireAuth>} />
        {/* Seller Central's return trip lands here: a signed-out session must
            still see the result, so this page sits outside RequireAuth. */}
        <Route path="/amazon-connected" element={<AmazonConnectedPage />} />
        {/* The owner console itself sends non-owner accounts to their dashboard. */}
        <Route path="/admin" element={<RequireAuth><AdminConsolePage /></RequireAuth>} />
        <Route path="/apps" element={<RequireAuth><AppMarketplacePage /></RequireAuth>} />
        <Route path="/my-installed-apps" element={<RequireAuth><MyInstalledAppsPage /></RequireAuth>} />
        <Route path="/settings" element={<RequireAuth><PremiumApp initialView="settings" /></RequireAuth>} />
        <Route path="/high-demanding" element={discovery('high-demanding')} />
        <Route path="/top-trending" element={discovery('top-trending')} />
        <Route path="/top-rated" element={discovery('top-rated')} />
        <Route path="/dashboard" element={<RequireAuth><PremiumApp /></RequireAuth>} />
        <Route path="/search" element={<RequireAuth><SearchPage /></RequireAuth>} />
        <Route path="/dashboard/product/:id" element={<RequireAuth><ProductIntelligence /></RequireAuth>} />
        {/* One owner console, not two: the old /dashboard/admin panel was open to
            every signed-in account and showed invented figures. */}
        <Route path="/dashboard/admin" element={<Navigate to="/admin" replace />} />
        <Route path="/dashboard/*" element={<Navigate to="/dashboard" replace />} />
        {/* Pricing only ever means the plan screen; /app was a shell whose sections
            all said "coming soon", so it opens the real workspace. */}
        <Route path="/pricing" element={<Navigate to="/subscribe" replace />} />
        <Route path="/app" element={<Navigate to="/dashboard" replace />} />
        <Route path="/app/pricing" element={<Navigate to="/subscribe" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
