import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import AppRoutes from './routes'
import { ShippingProvider } from './components/ShippingProvider'
import AuthBoot from './components/AuthBoot'
import PlanProvider from './components/PlanProvider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <PlanProvider>
        <ShippingProvider>
          <AuthBoot>
            <AppRoutes />
          </AuthBoot>
        </ShippingProvider>
      </PlanProvider>
    </BrowserRouter>
  </StrictMode>,
)
