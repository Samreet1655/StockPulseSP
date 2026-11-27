import { useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts';
import { DollarSign, ShoppingBag, Layers, Warehouse } from 'lucide-react';
import useFetch from '../../utils/useFetch';
import { Kpi, Skeleton, ErrorState, Empty } from '../../components/ui';
import { money } from '../../utils/format';

export default function Analytics() {
  const [days, setDays] = useState(30), { data, loading, error, reload } = useFetch('/analytics', { days });
  return (
    <div className="mx-auto max-w-6xl"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">Analytics</h1>
      <select aria-label="Period" className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></div>
      <p className="mt-1 text-navy-600">Calculated from your orders and inventory. Cancelled orders are excluded.</p>
      {loading ? <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}</div> : error ? <div className="mt-6"><ErrorState message={error} onRetry={reload} /></div> : <>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Kpi icon={DollarSign} label="Revenue" value={money(data.sales.totalRevenue)} /><Kpi icon={ShoppingBag} label="Orders" value={data.sales.totalOrders} /><Kpi icon={Layers} label="Units sold" value={data.sales.totalUnits.toLocaleString()} /><Kpi icon={Warehouse} label="Inventory value" value={money(data.valuation.totalValue)} /></div>
        <div className="card mt-6 p-5"><h2 className="font-bold">Revenue per day</h2><div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.sales.series} margin={{ left: 0, right: 8, top: 4 }}><CartesianGrid stroke="#E7E2D8" vertical={false} /><XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fontSize: 12 }} minTickGap={24} /><YAxis tick={{ fontSize: 12 }} width={56} tickFormatter={(v) => `$${v}`} /><Tooltip formatter={(v) => money(v)} /><Area type="monotone" dataKey="revenue" stroke="#0E8A63" fill="#E8F5EF" strokeWidth={2} /></AreaChart></ResponsiveContainer></div></div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="card p-5"><h2 className="font-bold">Inventory value by category</h2>{!data.valuation.byCategory.length ? <Empty title="No stock" /> : <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.valuation.byCategory} layout="vertical" margin={{ left: 16, right: 8 }}><CartesianGrid stroke="#E7E2D8" horizontal={false} /><XAxis type="number" tick={{ fontSize: 12 }} tickFormatter={(v) => `$${v}`} /><YAxis type="category" dataKey="category" width={100} tick={{ fontSize: 12 }} /><Tooltip formatter={(v) => money(v)} /><Bar dataKey="value" fill="#14304D" radius={[0, 3, 3, 0]} /></BarChart></ResponsiveContainer></div>}</div>
          <div className="card p-5"><h2 className="font-bold">Top products by revenue</h2>{!data.topProducts.length ? <p className="mt-4 text-sm text-navy-600">No sales in this period.</p> : <table className="mt-3 w-full text-sm"><thead><tr><th className="th px-0">Product</th><th className="th px-0 text-right">Units</th><th className="th px-0 text-right">Revenue</th></tr></thead><tbody>{data.topProducts.map((t) => <tr key={t.productId} className="border-t border-line"><td className="py-2">{t.name}</td><td className="py-2 text-right">{t.units}</td><td className="py-2 text-right font-semibold">{money(t.revenue)}</td></tr>)}</tbody></table>}</div></div></>}
    </div>);
}
