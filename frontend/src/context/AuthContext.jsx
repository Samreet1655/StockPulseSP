import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';
const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('sp_user')); } catch { return null; } });
  const persist = ({ user, token }) => { localStorage.setItem('sp_token', token); localStorage.setItem('sp_user', JSON.stringify(user)); setUser(user); return user; };
  const registerSupplier = async (body) => persist((await api.post('/auth/register-supplier', body)).data.data);
  const updateUser = (u) => { localStorage.setItem('sp_user', JSON.stringify(u)); setUser(u); };
  // Re-reads the account from the server (e.g. so a supplier sees an approval without logging in again).
  const refreshUser = async () => { const r = await api.get('/auth/me'); updateUser(r.data.data.user); return r.data.data.user; };
  useEffect(() => { if (localStorage.getItem('sp_token')) refreshUser().catch(() => {}); }, []);
  const login = async (body) => persist((await api.post('/auth/login', body)).data.data);
  const register = async (body) => persist((await api.post('/auth/register', body)).data.data);
  const logout = () => { localStorage.removeItem('sp_token'); localStorage.removeItem('sp_user'); setUser(null); };
  return <Ctx.Provider value={{ user, login, register, registerSupplier, refreshUser, updateUser, logout, isAdmin: user?.role === 'admin', isStaff: !!user && user.role !== 'retailer' }}>{children}</Ctx.Provider>;
}
