import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { LayoutDashboard, Boxes, ClipboardList, LogOut, Store, Menu, X, Truck, Warehouse, History, BarChart3, Users, UserCog, Clock, RefreshCw } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { Navbar, Footer, Logo } from '../components/shop';
import { useAuth } from '../context/AuthContext';

export const ShopLayout = () => <div className="flex min-h-screen flex-col"><Navbar /><main className="flex-1"><Outlet /></main><Footer /></div>;

const NAV = [['/admin', LayoutDashboard, 'Overview', ['admin', 'supplier'], true], ['/admin/products', Boxes, 'Products', ['admin', 'supplier']], ['/admin/orders', ClipboardList, 'Orders', ['admin', 'supplier']],
  ['/admin/replenishment', Truck, 'Replenishment', ['admin', 'supplier']], ['/admin/warehouses', Warehouse, 'Warehouses', ['admin']], ['/admin/movements', History, 'Stock history', ['admin']], ['/admin/suppliers', Users, 'Suppliers', ['admin']], ['/admin/analytics', BarChart3, 'Analytics', ['admin', 'supplier']], ['/admin/profile', UserCog, 'My profile', ['admin', 'supplier']]];

const GATE = {
  pending: ['Your application is under review', 'Thanks for applying. An admin will review your company details soon. You will get an email as soon as there is a decision, and you can check here at any time.'],
  rejected: ['Your application was not approved', 'You can contact our team if you think this is a mistake.'],
  suspended: ['Your supplier account is suspended', 'Your products are hidden from the storefront until the account is reinstated.'],
};
function SupplierGate() {
  const { user, logout, refreshUser } = useAuth(), toast = useToast(), nav = useNavigate(), [busy, setBusy] = useState(false);
  const [title, text] = GATE[user.supplierStatus] || GATE.pending;
  const check = async () => { setBusy(true); try { const u = await refreshUser(); toast(u.supplierStatus === 'approved' ? 'You are approved. Welcome aboard.' : `Status: ${u.supplierStatus}`); } catch { toast('Could not check right now', 'error'); } finally { setBusy(false); } };
  return (
    <div className="flex min-h-screen items-center justify-center p-4"><div className="card w-full max-w-md p-8 text-center">
      <Clock className="mx-auto h-9 w-9 text-em-600" /><h1 className="mt-3 text-2xl font-bold">{title}</h1><p className="mt-2 text-sm text-navy-600">{text}</p>
      {user.statusNote && <p className="mt-4 rounded-md bg-paper p-3 text-left text-sm"><span className="font-semibold">Note from the team: </span>{user.statusNote}</p>}
      <p className="mt-4 text-sm text-navy-600">{user.company} · {user.email}</p>
      <div className="mt-6 flex flex-col gap-2"><button className="btn-accent" disabled={busy} onClick={check}><RefreshCw className="h-4 w-4" />{busy ? 'Checking…' : 'Check status'}</button>
        <Link to="/account/profile" className="btn-ghost">Edit my details</Link><button className="btn-ghost" onClick={() => { logout(); nav('/'); }}>Log out</button></div></div></div>);
}
export function AdminLayout() {
  const { user, logout } = useAuth(), nav = useNavigate(), [open, setOpen] = useState(false);
  if (user.role === 'supplier' && user.supplierStatus !== 'approved') return <SupplierGate />;
  const cls = ({ isActive }) => `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-semibold ${isActive ? 'bg-white/10 text-white' : 'text-navy-400 hover:text-white'}`;
  const side = (
    <div className="flex h-full flex-col p-4"><Logo dark />
      <nav className="mt-8 flex flex-col gap-1" onClick={() => setOpen(false)}>
        {NAV.filter((n) => n[3].includes(user.role)).map(([to, I, label, , end]) => <NavLink key={to} end={end} to={to} className={cls}><I className="h-4 w-4" />{label}</NavLink>)}</nav>
      <div className="mt-auto space-y-1 border-t border-white/10 pt-4 text-sm">
        <div className="px-3 pb-2 text-navy-400">{user.name} · {user.role}</div>
        <Link to="/" className={cls({ isActive: false })}><Store className="h-4 w-4" />View storefront</Link>
        <button className={`${cls({ isActive: false })} w-full`} onClick={() => { logout(); nav('/'); }}><LogOut className="h-4 w-4" />Log out</button></div></div>);
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-60 shrink-0 bg-navy-950 lg:block">{side}</aside>
      <div className="flex items-center justify-between bg-navy-950 px-4 py-3 text-white lg:hidden"><Logo dark /><button aria-label="Menu" onClick={() => setOpen(true)}><Menu /></button></div>
      {open && <div className="fixed inset-0 z-50 lg:hidden"><div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} /><aside className="relative h-full w-64 bg-navy-950"><button aria-label="Close menu" className="absolute right-3 top-4 text-white" onClick={() => setOpen(false)}><X /></button>{side}</aside></div>}
      <main className="min-w-0 flex-1 p-4 sm:p-8"><Outlet /></main>
    </div>);
}
