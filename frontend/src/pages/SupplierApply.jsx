import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext'; import { useToast } from '../context/ToastContext';
import { Field } from '../components/ui';
import { errorInfo } from '../services/api';

export default function SupplierApply() {
  const { registerSupplier } = useAuth(), nav = useNavigate(), toast = useToast();
  const [v, setV] = useState({ name: '', email: '', password: '', company: '', phone: '', address: '', taxId: '' }), [err, setErr] = useState({}), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr({}); setMsg('');
    const l = {};
    if (v.name.trim().length < 2) l.name = 'Enter your name';
    if (v.company.trim().length < 2) l.company = 'Enter your company name';
    if (!/^\S+@\S+\.\S+$/.test(v.email)) l.email = 'Enter a valid email address';
    if (!/^[0-9+()\-\s]{7,20}$/.test(v.phone.trim())) l.phone = 'Enter a valid phone number';
    if (v.address.trim().length < 5) l.address = 'Enter your business address';
    if (v.taxId.trim().length < 5) l.taxId = 'Enter your tax or business registration number';
    if (v.password.length < 8) l.password = 'Use at least 8 characters';
    if (Object.keys(l).length) return setErr(l);
    setBusy(true);
    try { await registerSupplier(v); toast('Application sent. We will email you after review.'); nav('/admin', { replace: true }); }
    catch (x) { const i = errorInfo(x); setErr(i.fields); setMsg(i.message); setBusy(false); }
  };
  const f = (k, label, props = {}) => <Field label={label} error={err[k]}><input className="input" value={v[k]} onChange={set(k)} {...props} /></Field>;
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <form onSubmit={submit} noValidate className="card space-y-4 p-6 sm:p-8">
        <div><h1 className="text-2xl font-bold">Apply to sell on StockPulse</h1><p className="mt-1 text-sm text-navy-600">Tell us about your business. An admin reviews every application before you can list products or receive orders.</p></div>
        {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-danger" role="alert">{msg}</p>}
        <div className="grid gap-4 sm:grid-cols-2">{f('company', 'Company name', { autoComplete: 'organization' })}{f('taxId', 'Tax / registration number')}{f('name', 'Your name', { autoComplete: 'name' })}{f('phone', 'Business phone', { autoComplete: 'tel' })}</div>
        {f('address', 'Business address', { autoComplete: 'street-address' })}
        <div className="grid gap-4 sm:grid-cols-2">{f('email', 'Email', { type: 'email', autoComplete: 'email' })}{f('password', 'Password', { type: 'password', autoComplete: 'new-password' })}</div>
        <button className="btn-accent w-full py-3" disabled={busy}>{busy ? 'Sending…' : 'Submit application'}</button>
        <p className="text-center text-sm text-navy-600">Already applied? <Link className="font-semibold text-em-700" to="/login">Log in to check status</Link></p>
      </form></div>);
}
