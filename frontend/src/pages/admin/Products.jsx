import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Warehouse, Upload } from 'lucide-react';
import useFetch from '../../utils/useFetch';
import api, { errorInfo } from '../../services/api';
import { StockBadge, Skeleton, Empty, ErrorState, Modal, ConfirmDialog, Field, ProductImage } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { money } from '../../utils/format';

const blank = { name: '', sku: '', category: '', description: '', basePrice: '', minOrderQty: 1, stockQuantity: 0, lowStockThreshold: 10, targetStockLevel: 50, image: '', tiers: '', active: true, supplier: '' };
const toForm = (p) => ({ ...p, image: p.images?.[0] || '', supplier: p.supplier?._id || '', tiers: (p.bulkTiers || []).map((t) => `${t.minQty}:${t.price}`).join(', ') });

function ProductForm({ initial, onClose, onSaved }) {
  const { isAdmin } = useAuth(), toast = useToast(), suppliers = useFetch(isAdmin ? '/auth/suppliers' : null);
  const [v, setV] = useState(initial ? toForm(initial) : blank), [err, setErr] = useState({}), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [up, setUp] = useState(false);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const upload = async (file) => {
    if (!file) return; setUp(true); setErr({ ...err, images: undefined });
    const fd = new FormData(); fd.append('image', file);
    try { const r = await api.post('/uploads', fd); setV((x) => ({ ...x, image: r.data.data.url })); } catch (x) { setErr((e) => ({ ...e, images: errorInfo(x).message })); } finally { setUp(false); }
  };
  const submit = async (e) => {
    e.preventDefault(); setErr({}); setMsg('');
    const tiers = v.tiers.split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(':'); return { minQty: Number(a), price: Number(b) }; });
    if (tiers.some((t) => !(t.minQty >= 2) || !(t.price > 0))) return setErr({ bulkTiers: 'Use the format 24:16.90, 60:15.40' });
    const body = { name: v.name, sku: v.sku, category: v.category, description: v.description, basePrice: v.basePrice, minOrderQty: v.minOrderQty, lowStockThreshold: v.lowStockThreshold, targetStockLevel: v.targetStockLevel, images: v.image ? [v.image] : [], bulkTiers: tiers, active: v.active, ...(isAdmin && { supplier: v.supplier || null }), ...(!initial && isAdmin && { stockQuantity: v.stockQuantity }) };
    setBusy(true);
    try { initial ? await api.put(`/products/${initial._id}`, body) : await api.post('/products', body); toast(initial ? 'Product updated' : 'Product created'); onSaved(); }
    catch (x) { const i = errorInfo(x); setErr(i.fields); setMsg(i.message); setBusy(false); }
  };
  const n = (k, label, hint) => <Field label={label} error={err[k]} hint={hint}><input type="number" min="0" step={k === 'basePrice' ? '0.01' : '1'} className="input" value={v[k]} onChange={set(k)} /></Field>;
  return (
    <Modal wide title={initial ? 'Edit product' : 'New product'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-4">
        {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-danger" role="alert">{msg}</p>}
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" error={err.name}><input className="input" value={v.name} onChange={set('name')} /></Field><Field label="SKU" error={err.sku}><input className="input" value={v.sku} onChange={set('sku')} /></Field>
          <Field label="Category" error={err.category}><input className="input" value={v.category} onChange={set('category')} /></Field>{n('basePrice', 'Base price (USD)')}
          {n('minOrderQty', 'Minimum order quantity')}{n('lowStockThreshold', 'Low-stock threshold', 'Flag when stock is at or below this')}{n('targetStockLevel', 'Target stock level', 'Reorder suggestion = target minus current stock')}
          {!initial && isAdmin && n('stockQuantity', 'Initial stock', 'Placed in the first warehouse')}
          {isAdmin && <Field label="Supplier" error={err.supplier}><select className="input" value={v.supplier} onChange={set('supplier')}><option value="">No supplier</option>{(suppliers.data || []).map((s) => <option key={s._id} value={s._id}>{s.company || s.name}</option>)}</select></Field>}</div>
        {initial && isAdmin && <p className="text-xs text-navy-600">To change stock, use the warehouse button in the product table.</p>}
        <Field label="Bulk tiers" error={err.bulkTiers} hint="Quantity:price pairs, e.g. 24:16.90, 60:15.40"><input className="input" value={v.tiers} onChange={set('tiers')} /></Field>
        <Field label="Product image" error={err.images} hint="JPEG, PNG or WebP, up to 2 MB. Or paste an image URL.">
          <div className="flex items-center gap-3">{v.image && <ProductImage src={v.image} alt="" className="h-14 w-14 shrink-0 rounded-md" />}
            <input className="input" value={v.image} onChange={set('image')} placeholder="https://… or upload" />
            <label className="btn-ghost cursor-pointer whitespace-nowrap"><Upload className="h-4 w-4" />{up ? 'Uploading…' : 'Upload'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={up} onChange={(e) => upload(e.target.files[0])} /></label></div></Field>
        <Field label="Description" error={err.description}><textarea rows={3} className="input" value={v.description} onChange={set('description')} /></Field>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={v.active} onChange={set('active')} className="h-4 w-4 accent-em-600" />Visible in the storefront</label>
        <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-accent" disabled={busy || up}>{busy ? 'Saving…' : 'Save product'}</button></div>
      </form></Modal>);
}
function StockModal({ p, onClose, onChanged }) {
  const { data, loading, error, reload } = useFetch(`/inventory/products/${p._id}/stock`), toast = useToast();
  const [vals, setVals] = useState({}), [busy, setBusy] = useState(null);
  const save = async (w) => {
    setBusy(w._id);
    try { await api.put(`/inventory/products/${p._id}/warehouses/${w._id}`, { quantity: vals[w._id] }); toast(`${w.name} updated`); setVals((x) => { const n = { ...x }; delete n[w._id]; return n; }); reload(); onChanged(); }
    catch (e) { toast(errorInfo(e).message, 'error'); } finally { setBusy(null); }
  };
  return (
    <Modal title={`Stock: ${p.name}`} onClose={onClose}>
      {loading ? <Skeleton className="h-24" /> : error ? <ErrorState message={error} onRetry={reload} /> : !data.length ? <Empty title="No warehouses yet" hint="Create a warehouse first." /> :
        <div className="space-y-3">{data.map(({ warehouse: w, quantity }) => (
          <div key={w._id} className="flex items-center justify-between gap-3"><div><p className="font-semibold">{w.name}</p><p className="text-xs text-navy-600">{w.location}</p></div>
            <div className="flex items-center gap-2"><input aria-label={`Units in ${w.name}`} type="number" min="0" className="input w-24 py-1.5" value={vals[w._id] ?? quantity} onChange={(e) => setVals({ ...vals, [w._id]: e.target.value })} />
              <button className="btn-primary px-3 py-1.5" disabled={busy === w._id || vals[w._id] === undefined || Number(vals[w._id]) === quantity} onClick={() => save(w)}>Save</button></div></div>))}
          <p className="border-t border-line pt-3 text-sm text-navy-600">Total across warehouses: <span className="font-bold text-navy-950">{data.reduce((s, r) => s + r.quantity, 0)}</span>. Every change is recorded in Stock history.</p></div>}
    </Modal>);
}
export default function AdminProducts() {
  const { isAdmin } = useAuth(), toast = useToast();
  const [q, setQ] = useState(''), [dq, setDq] = useState(''), [page, setPage] = useState(1), [form, setForm] = useState(null), [del, setDel] = useState(null), [stock, setStock] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  const { data, meta, loading, error, reload } = useFetch('/inventory/products', { q: dq, page, limit: 15 });
  const remove = async () => { setBusy(true); try { await api.delete(`/products/${del._id}`); toast(`${del.name} deactivated`); setDel(null); reload(); } catch (e) { toast(errorInfo(e).message, 'error'); } finally { setBusy(false); } };
  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">Products</h1><button className="btn-accent" onClick={() => setForm({})}><Plus className="h-4 w-4" />New product</button></div>
      <div className="relative mt-5 max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" /><input aria-label="Search products" className="input pl-9" placeholder="Search by name or SKU" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="mt-5">{loading ? <Skeleton className="h-72" /> : error ? <ErrorState message={error} onRetry={reload} /> : !data.length ? <Empty title="No products found" hint="Try another search, or create a new product." />
        : <><div className="card overflow-x-auto"><table className="w-full min-w-[820px]"><thead className="border-b border-line"><tr><th className="th">Product</th><th className="th">Category</th>{isAdmin && <th className="th">Supplier</th>}<th className="th">Price</th><th className="th">Stock</th><th className="th text-right">Actions</th></tr></thead>
          <tbody className="divide-y divide-line">{data.map((p) => <tr key={p._id} className={p.active ? '' : 'opacity-55'}>
            <td className="td"><div className="flex items-center gap-3"><ProductImage src={p.images[0]} alt="" className="h-10 w-10 shrink-0 rounded" /><div><p className="font-semibold">{p.name}</p><p className="text-xs text-navy-600">{p.sku}{!p.active && ' · Inactive'}</p></div></div></td>
            <td className="td">{p.category}</td>{isAdmin && <td className="td text-navy-600">{p.supplier?.company || p.supplier?.name || 'None'}</td>}<td className="td">{money(p.basePrice)}</td>
            <td className="td"><span className="mr-2 font-semibold">{p.stockQuantity}</span><StockBadge status={p.stockStatus} />{p.suggestedReplenishment > 0 && <p className="mt-1 text-xs text-navy-600" title={p.restockReason}>Reorder {p.suggestedReplenishment}</p>}</td>
            <td className="td"><div className="flex justify-end gap-1">{isAdmin && <button aria-label={`Stock for ${p.name}`} className="rounded p-2 hover:bg-paper" onClick={() => setStock(p)}><Warehouse className="h-4 w-4" /></button>}
              <button aria-label={`Edit ${p.name}`} className="rounded p-2 hover:bg-paper" onClick={() => setForm(p)}><Pencil className="h-4 w-4" /></button>{p.active && <button aria-label={`Deactivate ${p.name}`} className="rounded p-2 text-danger hover:bg-paper" onClick={() => setDel(p)}><Trash2 className="h-4 w-4" /></button>}</div></td></tr>)}</tbody></table></div>
          {meta.pages > 1 && <div className="mt-4 flex items-center justify-center gap-3"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span className="text-sm">Page {meta.page} of {meta.pages}</span><button className="btn-ghost" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Next</button></div>}</>}</div>
      {form && <ProductForm initial={form._id ? form : null} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
      {stock && <StockModal p={stock} onClose={() => setStock(null)} onChanged={reload} />}
      {del && <ConfirmDialog title="Deactivate product?" message={`${del.name} will be hidden from the storefront. Existing orders keep their records, and you can reactivate it by editing the product.`} confirmLabel="Deactivate" busy={busy} onConfirm={remove} onCancel={() => setDel(null)} />}
    </div>);
}
