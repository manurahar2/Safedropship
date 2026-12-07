import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth from './components/RequireAuth'
import SubscriptionGate from './components/SubscriptionGate'

/* Every route is its own chunk: a phone on 3G opening /search downloads the
   results page and nothing else — not the login card, the admin console, the
   analytics suite or the supplier workspace. */
const LoginPage = lazy(() => import('./pages/LoginPage'))
const SignupPage = lazy(() => import('./pages/SignupPage'))
const Landing = lazy(() => import('./pages/Landing'))
const Workspace = lazy(() => import('./pages/Workspace'))
const ProductIntelligence = lazy(() => import('./pages/ProductIntelligence'))
const AdminPanel = lazy(() => import('./pages/AdminPanel'))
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

const discovery = (tab: 'high-demanding' | 'top-trending' | 'top-rated') => (
  <RequireAuth>
    <SubscriptionGate>
      <DiscoveryPage tab={tab} />
    </SubscriptionGate>
  </RequireAuth>
)

/* The login and signup pages are the door: every workspace route sits behind
   RequireAuth, so a signed-out visitor can reach nothing but those two cards
   (and the password reset form they link to). */
export default function AppRoutes() {
  return (
    <Suspense fallback={<BootSplash />}>
      <Routes>
        <Route path="/" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/welcome" element={<RequireAuth><Landing /></RequireAuth>} />
        <Route path="/subscribe" element={<RequireAuth><SubscribePage /></RequireAuth>} />
        {/* Seller Central's return trip lands here: a signed-out session must
            still see the result, so this page sits outside RequireAuth. */}
        <Route path="/amazon-connected" element={<AmazonConnectedPage />} />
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
        <Route path="/dashboard/admin" element={<RequireAuth><AdminPanel /></RequireAuth>} />
        <Route path="/app" element={<RequireAuth><Workspace /></RequireAuth>} />
        <Route path="/app/pricing" element={<RequireAuth><Workspace initialView="billing" /></RequireAuth>} />
        <Route path="/pricing" element={<RequireAuth><Workspace initialView="billing" /></RequireAuth>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
