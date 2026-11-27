import { useState } from 'react';
import { Check, X, Pause, RotateCcw } from 'lucide-react';
import useFetch from '../../utils/useFetch';
import api, { errorInfo } from '../../services/api';
import { OrderBadge, Skeleton, Empty, ErrorState, Modal, Field } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { date } from '../../utils/format';

const TABS = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['suspended', 'Suspended']];
function ReasonDialog({ s, status, onClose, onDone }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), toast = useToast();
  const go = async (e) => {
    e.preventDefault(); if (!note.trim()) return setErr('Give a short reason. The supplier will see it.');
    setBusy(true);
    try { await api.patch(`/suppliers/${s._id}/status`, { status, note }); toast(`${s.company} ${status}`); onDone(); } catch (x) { setErr(errorInfo(x).message); setBusy(false); }
  };
  return <Modal title={`${status === 'rejected' ? 'Reject' : 'Suspend'} ${s.company}`} onClose={onClose}><form onSubmit={go} noValidate className="space-y-4">
    <p className="text-sm text-navy-600">{status === 'suspended' ? 'Their products will be hidden from the storefront straight away.' : 'They will be told the application was not approved.'} The reason below is included in the email to the supplier.</p>
    <Field label="Reason" error={err}><textarea rows={3} className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-danger" disabled={busy}>{busy ? 'Working…' : status === 'rejected' ? 'Reject application' : 'Suspend supplier'}</button></div></form></Modal>;
}
export default function Suppliers() {
  const [tab, setTab] = useState('pending'), { data, meta, loading, error, reload } = useFetch('/suppliers', { status: tab }), toast = useToast();
  const [dlg, setDlg] = useState(null), [busy, setBusy] = useState(null);
  const quick = async (s, status) => {
    setBusy(s._id);
    try { await api.patch(`/suppliers/${s._id}/status`, { status }); toast(`${s.company} ${status}`); reload(); } catch (e) { toast(errorInfo(e).message, 'error'); reload(); } finally { setBusy(null); }
  };
  return (
    <div className="mx-auto max-w-6xl"><h1 className="text-3xl font-bold">Suppliers</h1><p className="mt-1 text-navy-600">Review applications and manage who can sell on the platform. Suppliers are emailed after every decision.</p>
      <div className="mt-6 flex flex-wrap gap-2" role="tablist">{TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`btn ${tab === k ? 'bg-navy-950 text-white' : 'border border-line bg-card hover:bg-paper'}`}>{label}<span className={tab === k ? 'text-navy-400' : 'text-navy-400'}>{meta?.counts?.[k] ?? 0}</span></button>)}</div>
      <div className="mt-5">{loading ? <Skeleton className="h-56" /> : error ? <ErrorState message={error} onRetry={reload} /> : !data.length ? <Empty title={`No ${tab} suppliers`} hint={tab === 'pending' ? 'New applications will show up here.' : undefined} />
        : <div className="space-y-3">{data.map((s) => (
          <div key={s._id} className="card p-5"><div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold">{s.company}</h2><OrderBadge status={s.supplierStatus} /></div>
              <p className="mt-1 text-sm text-navy-600">{s.name} · {s.email} · {s.phone}</p><p className="text-sm text-navy-600">{s.address}</p>
              <p className="mt-1 text-xs text-navy-600">Tax ID {s.taxId} · Applied {date(s.createdAt)} · {s.productCount} product{s.productCount === 1 ? '' : 's'}</p>
              {s.statusNote && <p className="mt-2 rounded-md bg-paper p-2 text-sm"><span className="font-semibold">Note: </span>{s.statusNote}</p>}</div>
            <div className="flex flex-wrap gap-2">
              {s.supplierStatus === 'pending' && <><button className="btn-accent" disabled={busy === s._id} onClick={() => quick(s, 'approved')}><Check className="h-4 w-4" />Approve</button><button className="btn-ghost" onClick={() => setDlg({ s, status: 'rejected' })}><X className="h-4 w-4" />Reject</button></>}
              {s.supplierStatus === 'approved' && <button className="btn-ghost" onClick={() => setDlg({ s, status: 'suspended' })}><Pause className="h-4 w-4" />Suspend</button>}
              {['rejected', 'suspended'].includes(s.supplierStatus) && <button className="btn-accent" disabled={busy === s._id} onClick={() => quick(s, 'approved')}><RotateCcw className="h-4 w-4" />{s.supplierStatus === 'suspended' ? 'Reinstate' : 'Approve'}</button>}
            </div></div></div>))}</div>}</div>
      {dlg && <ReasonDialog s={dlg.s} status={dlg.status} onClose={() => setDlg(null)} onDone={() => { setDlg(null); reload(); }} />}
    </div>);
}
