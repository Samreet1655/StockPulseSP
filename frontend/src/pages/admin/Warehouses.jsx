import { useState } from 'react';
import { Plus, Pencil } from 'lucide-react';
import useFetch from '../../utils/useFetch';
import api, { errorInfo } from '../../services/api';
import { Skeleton, Empty, ErrorState, Modal, Field } from '../../components/ui';
import { useToast } from '../../context/ToastContext';

function WarehouseForm({ initial, onClose, onSaved }) {
  const [v, setV] = useState(initial || { name: '', location: '', active: true }), [err, setErr] = useState({}), [busy, setBusy] = useState(false), toast = useToast();
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr({});
    try { const b = { name: v.name, location: v.location, active: v.active }; initial ? await api.put(`/warehouses/${initial._id}`, b) : await api.post('/warehouses', b); toast('Warehouse saved'); onSaved(); }
    catch (x) { const i = errorInfo(x); setErr({ ...i.fields, _: i.message }); setBusy(false); }
  };
  return <Modal title={initial ? 'Edit warehouse' : 'New warehouse'} onClose={onClose}><form onSubmit={submit} noValidate className="space-y-4">
    {err._ && !Object.keys(err).some((k) => k !== '_') && <p className="rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-danger" role="alert">{err._}</p>}
    <Field label="Name" error={err.name}><input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
    <Field label="Location" error={err.location}><input className="input" value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} /></Field>
    <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="h-4 w-4 accent-em-600" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} />Active (can hold and receive stock)</label>
    <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-accent" disabled={busy}>{busy ? 'Saving…' : 'Save warehouse'}</button></div></form></Modal>;
}
export default function Warehouses() {
  const { data, loading, error, reload } = useFetch('/warehouses'), [form, setForm] = useState(null);
  return (
    <div className="mx-auto max-w-4xl"><div className="flex items-center justify-between"><h1 className="text-3xl font-bold">Warehouses</h1><button className="btn-accent" onClick={() => setForm({})}><Plus className="h-4 w-4" />New warehouse</button></div>
      <p className="mt-1 text-navy-600">Stock is tracked per warehouse. Orders are fulfilled from the warehouses holding the most units first.</p>
      <div className="mt-6">{loading ? <Skeleton className="h-40" /> : error ? <ErrorState message={error} onRetry={reload} /> : !data.length ? <Empty title="No warehouses" hint="Create one to start holding stock." />
        : <div className="card divide-y divide-line">{data.map((w) => <div key={w._id} className="flex items-center justify-between p-4"><div><p className="font-bold">{w.name}{!w.active && <span className="ml-2 text-xs font-semibold text-navy-400">Inactive</span>}</p><p className="text-sm text-navy-600">{w.location || 'No location set'}</p></div><button aria-label={`Edit ${w.name}`} className="rounded p-2 hover:bg-paper" onClick={() => setForm(w)}><Pencil className="h-4 w-4" /></button></div>)}</div>}</div>
      {form && <WarehouseForm initial={form._id ? form : null} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}</div>);
}
