import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './index.css'
import Landing from './pages/Landing'
import Workspace from './pages/Workspace'
import ProductIntelligence from './pages/ProductIntelligence'
import AdminPanel from './pages/AdminPanel'
import AdminConsolePage from './pages/AdminConsolePage'
import DiscoveryPage from './pages/DiscoveryPage'
import AppMarketplacePage from './pages/AppMarketplacePage'
import MyInstalledAppsPage from './pages/MyInstalledAppsPage'
import PremiumApp from './premium/PremiumApp'
import SearchPage from './pages/SearchPage'
import ResetPassword from './pages/ResetPassword'
import SubscribePage from './pages/SubscribePage'
import { ShippingProvider } from './components/ShippingProvider'
import AuthBoot from './components/AuthBoot'
import PlanProvider from './components/PlanProvider'
import RequireAuth from './components/RequireAuth'
import SubscriptionGate from './components/SubscriptionGate'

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
          </AuthBoot>
        </ShippingProvider>
      </PlanProvider>
    </BrowserRouter>
  </StrictMode>,
)
