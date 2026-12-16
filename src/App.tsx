import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth'
import { AuthModal } from './components/AuthModal'
import { Layout } from './components/Layout'
import { AccountPage } from './pages/AccountPage'
import { AuthStandalonePage, ResetPasswordPage, VerifyEmailPage } from './pages/AuthPages'
import { ChangesPage } from './pages/ChangesPage'
import { CliPage } from './pages/CliPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { ProductsPage } from './pages/ProductsPage'
import { RelayDetailPage, RelaysPage } from './pages/RelaysPage'
import { ShopDetailPage, ShopsPage } from './pages/ShopsPage'
import { LegalPage, SupplierDetailPage, SuppliersPage } from './pages/SuppliersPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<ProductsPage />} />
            <Route path="/platforms/:platformKey" element={<ProductsPage />} />
            <Route path="/categories/:categoryCode" element={<ProductsPage />} />
            <Route path="/products/:productId" element={<ProductDetailPage />} />
            <Route path="/changes" element={<ChangesPage />} />
            <Route path="/shops" element={<ShopsPage />} />
            <Route path="/shops/:shopId" element={<ShopDetailPage />} />
            <Route path="/relays" element={<RelaysPage />} />
            <Route path="/relays/:relayId" element={<RelayDetailPage />} />
            <Route path="/suppliers" element={<SuppliersPage />} />
            <Route path="/suppliers/:supplierId" element={<SupplierDetailPage />} />
            <Route path="/cli" element={<CliPage />} />
            <Route path="/login" element={<AuthStandalonePage mode="login" />} />
            <Route path="/register" element={<AuthStandalonePage mode="register" />} />
            <Route path="/forgot-password" element={<AuthStandalonePage mode="forgot" />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/me" element={<AccountPage defaultTab="security" />} />
            <Route path="/me/favorites" element={<AccountPage defaultTab="favorites" />} />
            <Route path="/terms" element={<LegalPage mode="terms" />} />
            <Route path="/privacy" element={<LegalPage mode="privacy" />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Layout>
        <AuthModal />
      </AuthProvider>
    </BrowserRouter>
  )
}
