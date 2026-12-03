import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import ScrollToTop from './components/ScrollToTop'
import { captureAffiliateRef } from './utils/affiliateRef'
import AdminGuard from './components/AdminGuard'
import Home from './pages/Home'
import Shop from './pages/Shop'
import Perfumes from './pages/Perfumes'
import PerfumeryOils from './pages/PerfumeryOils'
import Muse from './pages/Muse'
import Search from './pages/Search'
import AnnouncementBar from './components/AnnouncementBar'
import WelcomeOffer from './components/WelcomeOffer'
import CartDrawer from './components/CartDrawer'
import QuickAddModal from './components/QuickAddModal'
import Toast from './components/Toast'
import MakePerfume from './pages/MakePerfume'
import ProductPage from './pages/ProductPage'
import CartPage from './pages/CartPage'
import CheckoutPage from './pages/CheckoutPage'
import OrderSuccess from './pages/OrderSuccess'
import About from './pages/About'
import Offers from './pages/Offers'
import Affiliate from './pages/Affiliate'
import AdminLogin from './pages/AdminLogin'
import AdminDashboard from './pages/AdminDashboard'
import './styles/globals.css'

// The admin area is a deliberately separate interface — no storefront
// navbar/footer there, so it doesn't get mixed up with the public site.
function StorefrontChrome({ children }) {
  const { pathname, search } = useLocation()
  const isAdmin = pathname.startsWith('/admin')
  // Affiliate links: remember ?ref=CODE from any page.
  useEffect(() => { if (!isAdmin) captureAffiliateRef(search) }, [search, isAdmin])
  return (
    <>
      {!isAdmin && <AnnouncementBar />}
      {!isAdmin && <Navbar />}
      {children}
      {!isAdmin && <Footer />}
      {!isAdmin && <WelcomeOffer />}
      {!isAdmin && <CartDrawer />}
      {!isAdmin && <QuickAddModal />}
      {!isAdmin && <Toast />}
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <StorefrontChrome>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/perfumes" element={<Perfumes />} />
          <Route path="/perfumery-oils" element={<PerfumeryOils />} />
          <Route path="/muse" element={<Muse />} />
          <Route path="/search" element={<Search />} />
          <Route path="/make-perfume" element={<MakePerfume />} />
          <Route path="/product/:id" element={<ProductPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/order-success" element={<OrderSuccess />} />
          <Route path="/about" element={<About />} />
          <Route path="/offers" element={<Offers />} />
          <Route path="/affiliate" element={<Affiliate />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin/*" element={<AdminGuard><AdminDashboard /></AdminGuard>} />
        </Routes>
      </StorefrontChrome>
    </BrowserRouter>
  )
}
