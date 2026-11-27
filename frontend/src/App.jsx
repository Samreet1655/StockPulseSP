import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { ShopLayout, AdminLayout } from './layouts/Layouts';
import Home from './pages/Home'; import Catalogue from './pages/Catalogue'; import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart'; import Checkout from './pages/Checkout'; import OrderDetail from './pages/OrderDetail'; import MyOrders from './pages/MyOrders';
import { Login, Register } from './pages/Auth'; import SupplierApply from './pages/SupplierApply'; import Profile from './pages/Profile'; import { ForgotPassword, ResetPassword } from './pages/PasswordPages'; import Suppliers from './pages/admin/Suppliers';
import Replenishment from './pages/admin/Replenishment'; import Warehouses from './pages/admin/Warehouses'; import Movements from './pages/admin/Movements';
import Dashboard from './pages/admin/Dashboard'; import AdminProducts from './pages/admin/Products'; import AdminOrders from './pages/admin/Orders';

const Analytics = lazy(() => import('./pages/admin/Analytics')); // keeps charts out of the main bundle

function Guard({ role, children }) {
  const roles = role ? [].concat(role) : null;
  const { user } = useAuth(), loc = useLocation();
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={user.role === 'retailer' ? '/' : '/admin'} replace />;
  return children;
}
export default function App() {
  return (
    <Routes>
      <Route element={<ShopLayout />}>
        <Route index element={<Home />} /><Route path="products" element={<Catalogue />} /><Route path="products/:slug" element={<ProductDetail />} />
        <Route path="cart" element={<Cart />} /><Route path="login" element={<Login />} /><Route path="register" element={<Register />} /><Route path="register/supplier" element={<SupplierApply />} /><Route path="forgot-password" element={<ForgotPassword />} /><Route path="reset-password" element={<ResetPassword />} />
        <Route path="account/profile" element={<Guard><Profile /></Guard>} />
        <Route path="checkout" element={<Guard role="retailer"><Checkout /></Guard>} />
        <Route path="orders/:id" element={<Guard><OrderDetail /></Guard>} />
        <Route path="account/orders" element={<Guard role="retailer"><MyOrders /></Guard>} />
      </Route>
      <Route path="admin" element={<Guard role={['admin', 'supplier']}><AdminLayout /></Guard>}>
        <Route index element={<Dashboard />} /><Route path="products" element={<AdminProducts />} /><Route path="orders" element={<AdminOrders />} /><Route path="replenishment" element={<Replenishment />} /><Route path="analytics" element={<Suspense fallback={<p className="p-8 text-navy-600">Loading charts…</p>}><Analytics /></Suspense>} />
        <Route path="suppliers" element={<Guard role="admin"><Suppliers /></Guard>} /><Route path="profile" element={<Profile />} />
        <Route path="warehouses" element={<Guard role="admin"><Warehouses /></Guard>} /><Route path="movements" element={<Guard role="admin"><Movements /></Guard>} />
      </Route>
      <Route path="*" element={<div className="p-20 text-center"><h1 className="text-3xl font-bold">Page not found</h1><a className="btn-primary mt-6" href="/">Back to home</a></div>} />
    </Routes>);
}
