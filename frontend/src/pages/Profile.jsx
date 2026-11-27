import { useState } from 'react';
import api, { errorInfo } from '../services/api';
import { useAuth } from '../context/AuthContext'; import { useToast } from '../context/ToastContext';
import { Field, OrderBadge } from '../components/ui';

export default function Profile() {
  const { user, updateUser } = useAuth(), toast = useToast();
  const [v, setV] = useState({ name: user.name || '', company: user.company || '', phone: user.phone || '', address: user.address || '' }), [err, setErr] = useState({}), [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' }), [perr, setPerr] = useState({}), [pbusy, setPbusy] = useState(false);
  const save = async (e) => {
    e.preventDefault(); setErr({}); setBusy(true);
    try { const r = await api.put('/auth/profile', v); updateUser(r.data.data.user); toast('Profile saved'); } catch (x) { setErr(errorInfo(x).fields); toast(errorInfo(x).message, 'error'); } finally { setBusy(false); }
  };
  const change = async (e) => {
    e.preventDefault(); setPerr({});
    if (pw.newPassword.length < 8) return setPerr({ newPassword: 'Use at least 8 characters' });
    if (pw.newPassword !== pw.confirm) return setPerr({ confirm: 'Passwords do not match' });
    setPbusy(true);
    try { await api.put('/auth/password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword }); toast('Password changed'); setPw({ currentPassword: '', newPassword: '', confirm: '' }); }
    catch (x) { setPerr(errorInfo(x).fields); } finally { setPbusy(false); }
  };
  const f = (k, label, props = {}) => <Field label={label} error={err[k]}><input className="input" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} {...props} /></Field>;
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6"><h1 className="text-3xl font-bold">My profile</h1>
      <form onSubmit={save} noValidate className="card space-y-4 p-6">
        <div className="flex flex-wrap items-center gap-3 text-sm"><span className="font-semibold">{user.email}</span><span className="rounded-full bg-paper px-2.5 py-0.5 text-xs font-semibold capitalize">{user.role}</span>{user.role === 'supplier' && <OrderBadge status={user.supplierStatus} />}</div>
        {user.role === 'supplier' && <p className="text-sm text-navy-600">Tax / registration number: <span className="font-semibold text-navy-950">{user.taxId}</span></p>}
        <div className="grid gap-4 sm:grid-cols-2">{f('name', 'Full name')}{f('company', user.role === 'supplier' ? 'Company name' : 'Company (optional)')}{f('phone', 'Phone')}</div>{f('address', 'Address')}
        <button className="btn-accent" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></form>
      <form onSubmit={change} noValidate className="card space-y-4 p-6"><h2 className="text-lg font-bold">Change password</h2>
        <Field label="Current password" error={perr.currentPassword}><input type="password" className="input" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" /></Field>
        <div className="grid gap-4 sm:grid-cols-2"><Field label="New password" error={perr.newPassword}><input type="password" className="input" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" /></Field>
          <Field label="Confirm new password" error={perr.confirm}><input type="password" className="input" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" /></Field></div>
        <button className="btn-primary" disabled={pbusy}>{pbusy ? 'Updating…' : 'Update password'}</button></form></div>);
}
