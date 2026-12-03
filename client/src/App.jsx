import { lazy, Suspense } from 'react'
import { SportLanding, SportStock } from './pages/SportLanding.jsx'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Home from './pages/Home.jsx'
import Shop from './pages/Shop.jsx'
import Product from './pages/Product.jsx'
import { ForgotPassword, Login, Register, ResetPassword, VerifyEmail } from './pages/Auth.jsx'
import ContentPage from './pages/ContentPage.jsx'
import AccountOrder, { OrderReceipt } from './pages/AccountOrder.jsx'
import Business, { BusinessJoin } from './pages/Business.jsx'
import KitDesigns, { KitDesignDetail } from './pages/KitDesigns.jsx'
import Unsubscribe from './pages/Unsubscribe.jsx'
import Account from './pages/Account.jsx'
import NotFound from './pages/NotFound.jsx'
import { CheckoutCancelled, CheckoutSuccess } from './pages/Checkout.jsx'
import Privacy from './pages/Privacy.jsx'
import Terms from './pages/Terms.jsx'
import Returns from './pages/Returns.jsx'
import Cookies from './pages/Cookies.jsx'
import Delivery from './pages/Delivery.jsx'
import Contact from './pages/Contact.jsx'
import KitBuilder, { KitCustomise, LockerRoom } from './pages/KitBuilder.jsx'
import ClubShop from './pages/ClubShop.jsx'
import SizeGuide from './pages/SizeGuide.jsx'
import SizeGuideProduct from './pages/SizeGuideProduct.jsx'
import Care from './pages/Care.jsx'
import Help from './pages/Help.jsx'
import { PhotoWall } from './pages/ComingSoon.jsx'

// The admin panel is only downloaded when an admin opens it.
const AdminLayout = lazy(() => import('./admin/AdminLayout.jsx'))
const Dashboard = lazy(() => import('./admin/Dashboard.jsx'))
const AdminProducts = lazy(() => import('./admin/Products.jsx'))
const ProductEditor = lazy(() => import('./admin/ProductEditor.jsx'))
const Taxonomy = lazy(() => import('./admin/Taxonomy.jsx'))
const AdminOrders = lazy(() => import('./admin/Orders.jsx'))
const AdminOrderDetail = lazy(() => import('./admin/Orders.jsx').then((m) => ({ default: m.OrderDetail })))
const AdminContent = lazy(() => import('./admin/Content.jsx'))
const AdminStaff = lazy(() => import('./admin/Staff.jsx'))
const AdminAudit = lazy(() => import('./admin/Audit.jsx'))
const named = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })))
const ops = () => import('./admin/Ops.jsx')
const b2b = () => import('./admin/B2B.jsx')
const kitAdmin = () => import('./admin/KitAdmin.jsx')
const AdminInventory = named(ops, 'Inventory')
const AdminReturns = named(ops, 'Returns')
const AdminCustomers = named(ops, 'Customers')
const AdminMessages = named(ops, 'Messages')
const AdminDiscounts = named(ops, 'Discounts')
const AdminDelivery = named(ops, 'Delivery')
const AdminReports = lazy(() => import('./admin/Reports.jsx'))
const AdminSettings = lazy(() => import('./admin/Settings.jsx'))
const AdminPriceGroups = named(b2b, 'PriceGroups')
const AdminClubs = named(b2b, 'Organisations')
const AdminBulk = named(b2b, 'BulkRequests')
const AdminQuotes = named(b2b, 'Quotes')
const AdminQuoteEditor = named(b2b, 'QuoteEditor')
const AdminKitRequests = named(kitAdmin, 'KitRequests')
const AdminKitRequest = named(kitAdmin, 'KitRequestDetail')
const AdminKitSettings = named(kitAdmin, 'KitSettings')

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="shop" element={<Shop />} />
        <Route path="shop/:category" element={<Shop />} />
        <Route path="product/:slug" element={<Product />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="p/:slug" element={<ContentPage />} />
        <Route path="account" element={<Account />} />
        <Route path="account/orders/:orderNumber" element={<AccountOrder />} />
        <Route path="account/kit" element={<KitDesigns />} />
        <Route path="account/kit/:id" element={<KitDesignDetail />} />
        <Route path="business" element={<Business />} />
        <Route path="business/join" element={<BusinessJoin />} />
        <Route path="business/:section" element={<Business />} />
        <Route path="newsletter/unsubscribe" element={<Unsubscribe />} />
        <Route path="checkout/success" element={<CheckoutSuccess />} />
        <Route path="checkout/cancelled" element={<CheckoutCancelled />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="returns" element={<Returns />} />
        <Route path="cookies" element={<Cookies />} />
        <Route path="delivery" element={<Delivery />} />
        <Route path="contact" element={<Contact />} />
        <Route path="kit-builder" element={<KitBuilder />} />
        <Route path="kit-builder/locker-room" element={<LockerRoom />} />
        <Route path="kit-builder/:sport" element={<KitBuilder />} />
        <Route path="kit-builder/:sport/:product" element={<KitBuilder />} />
        <Route path="kit-builder/:sport/:product/:design" element={<KitBuilder />} />
        <Route path="kit-builder/:sport/:product/:design/:colourway" element={<KitCustomise />} />
        <Route path="kit-designer" element={<Navigate to="/kit-builder" replace />} />
        <Route path="club-shop" element={<ClubShop />} />
        <Route path="sports/:sport" element={<SportLanding />} />
        <Route path="sports/:sport/shop" element={<SportStock />} />
        <Route path="photo-wall" element={<PhotoWall />} />
        <Route path="size-guide" element={<SizeGuide />} />
        <Route path="size-guide/:slug" element={<SizeGuideProduct />} />
        <Route path="care" element={<Care />} />
        <Route path="help" element={<Help />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* Printable receipt without the shop header and footer */}
      <Route path="account/orders/:orderNumber/receipt" element={<OrderReceipt />} />

      <Route
        path="admin"
        element={
          <Suspense fallback={<div className="min-h-screen bg-ink" />}>
            <AdminLayout />
          </Suspense>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="products" element={<AdminProducts />} />
        <Route path="products/new" element={<ProductEditor />} />
        <Route path="products/:id" element={<ProductEditor />} />
        <Route path="orders" element={<AdminOrders />} />
        <Route path="orders/:id" element={<AdminOrderDetail />} />
        <Route path="categories" element={<Taxonomy />} />
        <Route path="content" element={<AdminContent />} />
        <Route path="staff" element={<AdminStaff />} />
        <Route path="audit" element={<AdminAudit />} />
        <Route path="inventory" element={<AdminInventory />} />
        <Route path="returns" element={<AdminReturns />} />
        <Route path="customers" element={<AdminCustomers />} />
        <Route path="messages" element={<AdminMessages />} />
        <Route path="discounts" element={<AdminDiscounts />} />
        <Route path="delivery" element={<AdminDelivery />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="price-groups" element={<AdminPriceGroups />} />
        <Route path="clubs" element={<AdminClubs />} />
        <Route path="bulk-requests" element={<AdminBulk />} />
        <Route path="quotes" element={<AdminQuotes />} />
        <Route path="quotes/new" element={<AdminQuoteEditor />} />
        <Route path="quotes/:id" element={<AdminQuoteEditor />} />
        <Route path="kit-requests" element={<AdminKitRequests />} />
        <Route path="kit-requests/:id" element={<AdminKitRequest />} />
        <Route path="kit-settings" element={<AdminKitSettings />} />
      </Route>
    </Routes>
  )
}
