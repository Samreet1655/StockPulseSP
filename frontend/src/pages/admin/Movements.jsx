import { useState } from 'react';
import useFetch from '../../utils/useFetch';
import { Skeleton, Empty, ErrorState } from '../../components/ui';
const LABEL = { order: 'Order placed', cancellation: 'Order cancelled', adjustment: 'Manual adjustment', restock: 'Restock received' };
export default function Movements() {
  const [page, setPage] = useState(1), { data, meta, loading, error, reload } = useFetch('/inventory/movements', { page });
  return (
    <div className="mx-auto max-w-6xl"><h1 className="text-3xl font-bold">Stock history</h1><p className="mt-1 text-navy-600">Every change to stock, with who made it and why.</p>
      <div className="mt-6">{loading ? <Skeleton className="h-72" /> : error ? <ErrorState message={error} onRetry={reload} /> : !data.length ? <Empty title="No movements yet" />
        : <><div className="card overflow-x-auto"><table className="w-full min-w-[720px]"><thead className="border-b border-line"><tr><th className="th">When</th><th className="th">SKU</th><th className="th">Warehouse</th><th className="th">Event</th><th className="th text-right">Change</th><th className="th">By</th></tr></thead>
          <tbody className="divide-y divide-line">{data.map((m) => <tr key={m._id}><td className="td whitespace-nowrap">{new Date(m.createdAt).toLocaleString('en-GB')}</td><td className="td font-semibold">{m.sku}</td><td className="td">{m.warehouse?.name || '-'}</td><td className="td">{LABEL[m.type]}{m.note && <div className="text-xs text-navy-600">{m.note}</div>}</td>
            <td className={`td text-right font-bold ${m.delta > 0 ? 'text-em-700' : 'text-danger'}`}>{m.delta > 0 ? '+' : ''}{m.delta}</td><td className="td text-navy-600">{m.user?.name || 'System'}</td></tr>)}</tbody></table></div>
          {meta.pages > 1 && <div className="mt-4 flex items-center justify-center gap-3"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span className="text-sm">Page {meta.page} of {meta.pages}</span><button className="btn-ghost" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Next</button></div>}</>}</div></div>);
}
