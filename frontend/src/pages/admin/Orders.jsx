import { useState } from 'react';
import useFetch from '../../utils/useFetch';
import api, { errorInfo } from '../../services/api';
import { OrderBadge, Skeleton, Empty, ErrorState, Modal } from '../../components/ui';
import { OrderBody } from '../OrderDetail';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { money, date } from '../../utils/format';
const NEXT = { pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] };

export default function AdminOrders() {
  const { isAdmin } = useAuth(), { data, loading, error, reload } = useFetch('/orders'), toast = useToast();
  const [open, setOpen] = useState(null), [busy, setBusy] = useState(false);
  const options = open ? NEXT[open.status].filter((s) => isAdmin || ['confirmed', 'shipped'].includes(s)) : [];
  const change = async (status) => {
    if (!status) return; setBusy(true);
    try { const r = await api.patch(`/orders/${open._id}/status`, { status }); setOpen(r.data.data); toast(`Order marked ${status}`); reload(); }
    catch (e) { toast(errorInfo(e).message, 'error'); reload(); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-6xl"><h1 className="text-3xl font-bold">Orders</h1>{!isAdmin && <p className="mt-1 text-navy-600">Orders that include your products. You can confirm and ship them.</p>}
      <div className="mt-6">{loading ? <Skeleton className="h-64" /> : error ? <ErrorState message={error} onRetry={reload} /> : !data.length ? <Empty title="No orders yet" />
        : <div className="card overflow-x-auto"><table className="w-full min-w-[720px]"><thead className="border-b border-line"><tr><th className="th">Order</th><th className="th">Retailer</th><th className="th">Date</th><th className="th">Items</th><th className="th">Total</th><th className="th">Status</th></tr></thead>
          <tbody className="divide-y divide-line">{data.map((o) => <tr key={o._id} className="cursor-pointer hover:bg-paper" onClick={() => setOpen(o)}>
            <td className="td font-semibold"><button className="text-em-700 hover:underline" onClick={() => setOpen(o)}>#{o._id.slice(-8).toUpperCase()}</button></td><td className="td">{o.retailer?.company || o.retailer?.name}<div className="text-xs text-navy-600">{o.retailer?.email}</div></td><td className="td">{date(o.createdAt)}</td><td className="td">{o.items.reduce((s, i) => s + i.quantity, 0)} units</td><td className="td font-semibold">{money(o.total)}</td><td className="td"><OrderBadge status={o.status} /></td></tr>)}</tbody></table></div>}</div>
      {open && <Modal wide title={`Order #${open._id.slice(-8).toUpperCase()}`} onClose={() => setOpen(null)}>
        <div className="mb-4 flex flex-wrap items-center gap-3"><OrderBadge status={open.status} />
          {options.length ? <select aria-label="Move order to" className="input max-w-[200px]" disabled={busy} value="" onChange={(e) => change(e.target.value)}><option value="">Move to…</option>{options.map((s) => <option key={s} value={s}>{s}</option>)}</select> : <span className="text-xs text-navy-600">No further status changes available.</span>}
          {isAdmin && options.includes('cancelled') && <span className="text-xs text-navy-600">Cancelling returns stock to the warehouses it came from.</span>}</div>
        <OrderBody o={open} />
        {open.statusHistory?.length > 0 && <div className="card mt-4 p-5 text-sm"><h3 className="mb-2 font-bold">History</h3><ul className="space-y-1">{open.statusHistory.map((h, i) => <li key={i} className="flex justify-between"><span className="capitalize">{h.status}</span><span className="text-navy-600">{new Date(h.at).toLocaleString('en-GB')}</span></li>)}</ul></div>}</Modal>}
    </div>);
}
