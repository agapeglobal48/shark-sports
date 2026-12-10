import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { CartProvider } from './context/CartContext.jsx'
import { CatalogProvider } from './context/CatalogContext.jsx'
import { SiteProvider } from './context/SiteContext.jsx'
import { DialogProvider } from './components/Dialogs.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      {/* Respect the visitor's "reduce motion" setting */}
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <CatalogProvider>
            <SiteProvider>
              <CartProvider>
                <DialogProvider>
                  <App />
                </DialogProvider>
              </CartProvider>
            </SiteProvider>
          </CatalogProvider>
        </AuthProvider>
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>,
)
