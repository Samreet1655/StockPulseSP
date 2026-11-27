// Transparent rule-based restock recommendations. No forecasting model: demand is simply
// units sold (non-cancelled orders) over the last DEMAND_WINDOW_DAYS divided by that window.
const Order = require('../models/Order'), Product = require('../models/Product');
const num = (v, d) => (Number(v) > 0 ? Number(v) : d);
exports.compute = async (scope = {}) => {
  const days = num(process.env.DEMAND_WINDOW_DAYS, 30), lead = num(process.env.SUPPLIER_LEAD_DAYS, 7), safety = num(process.env.SAFETY_DAYS, 5), coverDays = num(process.env.COVER_DAYS, 14);
  const sold = await Order.aggregate([{ $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: new Date(Date.now() - days * 864e5) } } }, { $unwind: '$items' }, { $group: { _id: '$items.product', units: { $sum: '$items.quantity' } } }]);
  const unitsBy = new Map(sold.map((s) => [String(s._id), s.units]));
  const products = await Product.find({ active: true, ...scope }).populate('supplier', 'name company');
  const out = [];
  for (const p of products) {
    const units = unitsBy.get(String(p._id)) || 0, daily = units / days;
    const reorderPoint = Math.ceil(daily * (lead + safety));
    const belowThreshold = p.stockQuantity <= p.lowStockThreshold, belowPoint = daily > 0 && p.stockQuantity <= reorderPoint;
    if (!belowThreshold && !belowPoint) continue;
    const daysLeft = daily > 0 ? p.stockQuantity / daily : null;
    const qty = Math.max(p.targetStockLevel - p.stockQuantity, Math.ceil(daily * (lead + coverDays)) - p.stockQuantity, 1);
    const reasons = [];
    if (p.stockQuantity <= 0) reasons.push('Out of stock.');
    else if (belowThreshold) reasons.push(`Stock (${p.stockQuantity}) is at or below the alert threshold (${p.lowStockThreshold}).`);
    if (belowPoint) reasons.push(`${units} units sold in the last ${days} days (about ${daily.toFixed(1)} per day), so stock lasts roughly ${daysLeft.toFixed(0)} days. Supplier lead time plus safety buffer is ${lead + safety} days.`);
    else if (daily === 0) reasons.push(`No sales in the last ${days} days, so the suggestion uses the target level only.`);
    reasons.push(`Suggested order of ${qty} units is the larger of: target level (${p.targetStockLevel}) minus stock, or ${coverDays} days of demand after the ${lead}-day lead time.`);
    out.push({ product: p, stockQuantity: p.stockQuantity, unitsSold: units, dailyDemand: Math.round(daily * 100) / 100, daysOfCover: daysLeft === null ? null : Math.round(daysLeft * 10) / 10, reorderPoint, suggestedQuantity: qty, reasons, urgency: p.stockQuantity <= 0 ? 'critical' : daysLeft !== null && daysLeft < lead ? 'high' : 'medium' });
  }
  const rank = { critical: 0, high: 1, medium: 2 };
  return out.sort((a, b) => rank[a.urgency] - rank[b.urgency] || (a.daysOfCover ?? 1e9) - (b.daysOfCover ?? 1e9));
};
