import { useState } from 'react';
import useFetch from '../../utils/useFetch';
import api, { errorInfo } from '../../services/api';
import { OrderBadge, Skeleton, Empty, ErrorState, Modal, Field, StockBadge } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { date } from '../../utils/format';

const URG = { critical: 'bg-red-100 text-danger', high: 'bg-amber-100 text-warn', medium: 'bg-sky-100 text-sky-800' };
// [next status, label, roles]
const ACTIONS = { requested: [['approved', 'Approve', ['supplier', 'admin']], ['rejected', 'Reject', ['supplier', 'admin']], ['cancelled', 'Cancel', ['admin']]], approved: [['shipped', 'Mark shipped', ['supplier', 'admin']], ['cancelled', 'Cancel', ['admin']]], shipped: [['received', 'Mark received', ['admin']]] };

function RequestDialog({ rec, onClose, onDone }) {
  const wh = useFetch('/warehouses'), toast = useToast();
  const [w, setW] = useState(''), [qty, setQty] = useState(rec.suggestedQuantity), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState({}), [msg, setMsg] = useState('');
  const active = (wh.data || []).filter((x) => x.active), chosen = w || active[0]?._id;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr({}); setMsg('');
    try { await api.post('/replenishments', { product: rec.product._id, warehouse: chosen, quantity: qty, note }); toast('Replenishment requested'); onDone(); }
    catch (x) { const i = errorInfo(x); setErr(i.fields); setMsg(i.message); setBusy(false); }
  };
  return <Modal title={`Request stock: ${rec.product.name}`} onClose={onClose}><form onSubmit={submit} noValidate className="space-y-4">
    {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-danger" role="alert">{msg}</p>}
    <p className="text-sm text-navy-600">Supplier: <span className="font-semibold text-navy-950">{rec.product.supplier?.company || rec.product.supplier?.name || 'None assigned'}</span></p>
    <Field label="Deliver to warehouse" error={err.warehouse}><select className="input" value={chosen || ''} onChange={(e) => setW(e.target.value)}>{active.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}</select></Field>
    <Field label="Quantity" error={err.quantity} hint={`Suggested: ${rec.suggestedQuantity}`}><input type="number" min="1" className="input" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
    <Field label="Note for the supplier (optional)" error={err.note}><textarea rows={2} className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-accent" disabled={busy || !chosen}>{busy ? 'Sending…' : 'Send request'}</button></div></form></Modal>;
}
export default function Replenishment() {
  const { user, isAdmin } = useAuth(), toast = useToast();
  const recs = useFetch('/inventory/recommendations'), reqs = useFetch('/replenishments'), [dlg, setDlg] = useState(null), [busy, setBusy] = useState(null);
  const act = async (r, status) => {
    setBusy(r._id);
    try { await api.patch(`/replenishments/${r._id}/status`, { status }); toast(`Request ${status}`); reqs.reload(); if (status === 'received') recs.reload(); }
    catch (e) { toast(errorInfo(e).message, 'error'); reqs.reload(); } finally { setBusy(null); }
  };
  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <section><h1 className="text-3xl font-bold">Replenishment</h1>
        <h2 className="mt-6 text-xl font-bold">Recommended restocks</h2>
        <p className="mt-1 max-w-3xl text-sm text-navy-600">Rule-based, not predictive: a product is flagged when stock is at or below its alert threshold, or when recent sales would use it up before a supplier delivery could arrive. Every suggestion shows its working.</p>
        <div className="mt-4">{recs.loading ? <Skeleton className="h-40" /> : recs.error ? <ErrorState message={recs.error} onRetry={recs.reload} /> : !recs.data.length ? <Empty title="Nothing needs restocking" hint="All products are above their thresholds and have enough cover for recent demand." />
          : <div className="card divide-y divide-line">{recs.data.map((r) => (
            <div key={r.product._id} className="flex flex-wrap items-start justify-between gap-4 p-4"><div className="min-w-0 max-w-2xl">
              <p className="font-bold">{r.product.name} <span className="font-normal text-navy-600">· {r.product.sku}</span></p>
              <div className="mt-1 flex flex-wrap items-center gap-2"><StockBadge status={r.product.stockStatus} /><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${URG[r.urgency]}`}>{r.urgency}</span><span className="text-xs text-navy-600">{r.stockQuantity} in stock · {r.dailyDemand}/day · {r.daysOfCover === null ? 'no recent sales' : `${r.daysOfCover} days of cover`}</span></div>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-navy-600">{r.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
              <div className="text-right"><p className="font-display text-xl font-bold">Reorder {r.suggestedQuantity}</p>{isAdmin && <button className="btn-accent mt-2" disabled={!r.product.supplier} title={r.product.supplier ? '' : 'Assign a supplier first'} onClick={() => setDlg(r)}>Request restock</button>}</div></div>))}</div>}</div></section>
      <section><h2 className="text-xl font-bold">Requests</h2>
        <div className="mt-4">{reqs.loading ? <Skeleton className="h-40" /> : reqs.error ? <ErrorState message={reqs.error} onRetry={reqs.reload} /> : !reqs.data.length ? <Empty title="No requests yet" hint={isAdmin ? 'Create one from a recommendation above.' : 'Requests from the warehouse team will appear here.'} />
          : <div className="card overflow-x-auto"><table className="w-full min-w-[760px]"><thead className="border-b border-line"><tr><th className="th">Product</th><th className="th">Qty</th><th className="th">Warehouse</th>{isAdmin && <th className="th">Supplier</th>}<th className="th">Requested</th><th className="th">Status</th><th className="th text-right">Action</th></tr></thead>
            <tbody className="divide-y divide-line">{reqs.data.map((r) => <tr key={r._id}><td className="td"><p className="font-semibold">{r.productName}</p><p className="text-xs text-navy-600">{r.sku}</p></td><td className="td font-semibold">{r.quantity}</td><td className="td">{r.warehouse?.name}</td>{isAdmin && <td className="td">{r.supplier?.company || r.supplier?.name}</td>}<td className="td">{date(r.createdAt)}</td><td className="td"><OrderBadge status={r.status} /></td>
              <td className="td"><div className="flex flex-wrap justify-end gap-1">{(ACTIONS[r.status] || []).filter((a) => a[2].includes(user.role)).map(([s, label]) => <button key={s} className={s === 'cancelled' || s === 'rejected' ? 'btn-ghost px-2.5 py-1.5' : 'btn-primary px-2.5 py-1.5'} disabled={busy === r._id} onClick={() => act(r, s)}>{label}</button>)}</div></td></tr>)}</tbody></table></div>}</div></section>
      {dlg && <RequestDialog rec={dlg} onClose={() => setDlg(null)} onDone={() => { setDlg(null); reqs.reload(); }} />}
    </div>);
}
