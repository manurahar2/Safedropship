import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './index.css'
/* The marketing page, the shell and the results route are split into their own
   chunks: a phone on 3G opening /search no longer downloads the landing page. */
const Landing = lazy(() => import('./pages/Landing'))
import Workspace from './pages/Workspace'
import ProductIntelligence from './pages/ProductIntelligence'
import AdminPanel from './pages/AdminPanel'
import AdminConsolePage from './pages/AdminConsolePage'
import DiscoveryPage from './pages/DiscoveryPage'
import AppMarketplacePage from './pages/AppMarketplacePage'
import MyInstalledAppsPage from './pages/MyInstalledAppsPage'
const PremiumApp = lazy(() => import('./premium/PremiumApp'))
const SearchPage = lazy(() => import('./pages/SearchPage'))
import ResetPassword from './pages/ResetPassword'
import SubscribePage from './pages/SubscribePage'
import { ShippingProvider } from './components/ShippingProvider'
import AuthBoot from './components/AuthBoot'
import PlanProvider from './components/PlanProvider'
import RequireAuth from './components/RequireAuth'
import SubscriptionGate from './components/SubscriptionGate'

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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PlanProvider>
        <ShippingProvider>
          <AuthBoot>
            <Suspense fallback={<BootSplash />}>
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/subscribe" element={<RequireAuth><SubscribePage /></RequireAuth>} />
              <Route path="/admin" element={<RequireAuth><AdminConsolePage /></RequireAuth>} />
              <Route path="/apps" element={<RequireAuth><AppMarketplacePage /></RequireAuth>} />
              <Route path="/my-installed-apps" element={<RequireAuth><MyInstalledAppsPage /></RequireAuth>} />
              <Route path="/settings" element={<PremiumApp initialView="settings" />} />
              <Route path="/high-demanding" element={discovery('high-demanding')} />
              <Route path="/top-trending" element={discovery('top-trending')} />
              <Route path="/top-rated" element={discovery('top-rated')} />
              <Route path="/dashboard" element={<PremiumApp />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/dashboard/product/:id" element={<ProductIntelligence />} />
              <Route path="/dashboard/admin" element={<RequireAuth><AdminPanel /></RequireAuth>} />
              <Route path="/app" element={<Workspace />} />
              <Route path="/app/pricing" element={<Workspace initialView="billing" />} />
              <Route path="/pricing" element={<Workspace initialView="billing" />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </AuthBoot>
        </ShippingProvider>
      </PlanProvider>
    </BrowserRouter>
  </StrictMode>,
)
