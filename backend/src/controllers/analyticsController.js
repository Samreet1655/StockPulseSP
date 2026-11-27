const Product = require('../models/Product'), Order = require('../models/Order'), inv = require('../services/inventoryService'), cache = require('../services/cache');
const round = (n) => Math.round(n * 100) / 100;
exports.overview = async (req, res) => {
  const sup = req.user.role === 'supplier' ? inv.toObjectId(req.user.id) : null;
  const days = Math.min(90, Math.max(7, parseInt(req.query.days) || 30));
  res.json(await cache.cached(`analytics:${sup || 'all'}:${days}`, 60, async () => {
    const since = new Date(Date.now() - days * 864e5);
    const lines = [{ $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: since } } }, { $unwind: '$items' }, ...(sup ? [{ $match: { 'items.supplier': sup } }] : [])];
    const [valuation, daily, top] = await Promise.all([
      Product.aggregate([{ $match: { active: true, ...(sup && { supplier: sup }) } }, { $group: { _id: '$category', units: { $sum: '$stockQuantity' }, value: { $sum: { $multiply: ['$stockQuantity', '$basePrice'] } } } }, { $sort: { value: -1 } }]),
      Order.aggregate([...lines, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, revenue: { $sum: '$items.lineTotal' }, units: { $sum: '$items.quantity' }, orders: { $addToSet: '$_id' } } }, { $project: { revenue: 1, units: 1, orders: { $size: '$orders' } } }]),
      Order.aggregate([...lines, { $group: { _id: '$items.product', name: { $first: '$items.name' }, sku: { $first: '$items.sku' }, units: { $sum: '$items.quantity' }, revenue: { $sum: '$items.lineTotal' } } }, { $sort: { revenue: -1 } }, { $limit: 8 }]),
    ]);
    const byDay = new Map(daily.map((d) => [d._id, d])), series = [];
    for (let i = days - 1; i >= 0; i--) { const k = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), d = byDay.get(k); series.push({ date: k, revenue: round(d?.revenue || 0), units: d?.units || 0, orders: d?.orders || 0 }); }
    return { success: true, data: {
      valuation: { totalValue: round(valuation.reduce((s, v) => s + v.value, 0)), totalUnits: valuation.reduce((s, v) => s + v.units, 0), byCategory: valuation.map((v) => ({ category: v._id, units: v.units, value: round(v.value) })) },
      sales: { days, totalRevenue: round(series.reduce((s, d) => s + d.revenue, 0)), totalOrders: series.reduce((s, d) => s + d.orders, 0), totalUnits: series.reduce((s, d) => s + d.units, 0), series },
      topProducts: top.map((t) => ({ productId: t._id, name: t.name, sku: t.sku, units: t.units, revenue: round(t.revenue) })),
    } };
  }));
};
