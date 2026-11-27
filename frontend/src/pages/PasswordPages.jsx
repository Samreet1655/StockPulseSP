import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import api, { errorInfo } from '../services/api';
import { Field } from '../components/ui';
import { useToast } from '../context/ToastContext';

export function ForgotPassword() {
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [sent, setSent] = useState(false), [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address');
    setBusy(true);
    try { await api.post('/auth/forgot-password', { email }); setSent(true); } catch (x) { setErr(errorInfo(x).message); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-md px-4 py-14"><div className="card p-6 sm:p-8">
      {sent ? <div className="text-center"><MailCheck className="mx-auto h-9 w-9 text-em-600" /><h1 className="mt-3 text-2xl font-bold">Check your email</h1><p className="mt-2 text-sm text-navy-600">If an account exists for {email}, we sent a link to reset the password. It works for one hour.</p><Link to="/login" className="btn-ghost mt-6">Back to log in</Link></div>
        : <form onSubmit={submit} noValidate className="space-y-4"><h1 className="text-2xl font-bold">Forgot your password?</h1><p className="text-sm text-navy-600">Enter your email and we will send you a reset link.</p>
          <Field label="Email" error={err}><input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          <button className="btn-accent w-full py-3" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button><Link to="/login" className="block text-center text-sm font-semibold text-em-700">Back to log in</Link></form>}
    </div></div>);
}
export function ResetPassword() {
  const [sp] = useSearchParams(), nav = useNavigate(), toast = useToast(), email = sp.get('email') || '', token = sp.get('token') || '';
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [err, setErr] = useState({}), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setMsg('');
    const l = {}; if (pw.length < 8) l.password = 'Use at least 8 characters'; if (pw !== pw2) l.confirm = 'Passwords do not match';
    setErr(l); if (Object.keys(l).length) return;
    setBusy(true);
    try { await api.post('/auth/reset-password', { email, token, password: pw }); toast('Password updated. Log in with your new password.'); nav('/login', { replace: true }); }
    catch (x) { const i = errorInfo(x); setErr(i.fields); setMsg(i.message); setBusy(false); }
  };
  if (!email || !token) return <div className="mx-auto max-w-md px-4 py-14"><div className="card p-8 text-center"><h1 className="text-xl font-bold">This reset link is incomplete</h1><Link to="/forgot-password" className="btn-primary mt-5">Request a new link</Link></div></div>;
  return (
    <div className="mx-auto max-w-md px-4 py-14"><form onSubmit={submit} noValidate className="card space-y-4 p-6 sm:p-8"><h1 className="text-2xl font-bold">Choose a new password</h1>
      {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-danger" role="alert">{msg} <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link></p>}
      <Field label="New password" error={err.password} hint="At least 8 characters"><input type="password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
      <Field label="Confirm password" error={err.confirm}><input type="password" className="input" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
      <button className="btn-accent w-full py-3" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button></form></div>);
}
