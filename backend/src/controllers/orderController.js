const mongoose = require('mongoose');
const Order = require('../models/Order'), Product = require('../models/Product');
const AppError = require('../utils/AppError'), notify = require('../services/notifications'), User = require('../models/User'), inv = require('../services/inventoryService'), cache = require('../services/cache'), logger = require('../utils/logger');
const round = (n) => Math.round(n * 100) / 100;

// Suppliers only see their own lines of an order.
const forSupplier = (o, id) => { const x = o.toObject(); x.items = x.items.filter((i) => String(i.supplier) === id); x.subtotal = x.total = round(x.items.reduce((s, i) => s + i.lineTotal, 0)); return x; };
const shape = (o, user) => (user.role === 'supplier' ? forSupplier(o, user.id) : o);

exports.create = async (req, res) => {
  const { items, delivery, clientRequestId } = req.body;
  if (clientRequestId) { // duplicate-submission protection
    const dup = await Order.findOne({ retailer: req.user.id, clientRequestId });
    if (dup) return res.status(200).json({ success: true, data: dup, message: 'Order already placed' });
  }
  const wanted = new Map();
  for (const it of items) wanted.set(it.productId, (wanted.get(it.productId) || 0) + it.quantity);
  const products = await Product.find({ _id: { $in: [...wanted.keys()] }, active: true });
  if (products.length !== wanted.size) throw new AppError('One or more products are no longer available', 409);

  const lines = products.map((p) => {
    const quantity = wanted.get(String(p._id));
    if (quantity < p.minOrderQty) throw new AppError(`${p.name}: minimum order is ${p.minOrderQty} units`, 400);
    const unitPrice = p.unitPriceFor(quantity); // price is always computed server-side
    return { product: p._id, supplier: p.supplier, name: p.name, sku: p.sku, image: p.images[0], quantity, unitPrice, lineTotal: round(unitPrice * quantity) };
  });
  const subtotal = round(lines.reduce((s, l) => s + l.lineTotal, 0));
  const orderId = new mongoose.Types.ObjectId(), reserved = [];
  let order;
  try {
    for (const l of lines) {
      const allocations = await inv.deduct(l.product, l.quantity);
      if (!allocations) throw new AppError(`Not enough stock for ${l.name}. Reduce the quantity and try again.`, 409);
      l.allocations = allocations; reserved.push(l);
    }
    order = await Order.create({ _id: orderId, retailer: req.user.id, items: lines, subtotal, total: subtotal, delivery, clientRequestId, statusHistory: [{ status: 'pending', by: req.user.id }] });
  } catch (e) {
    for (const r of reserved) await inv.restore(r.product, r.allocations).catch((x) => logger.error('stock_rollback_failed', { sku: r.sku, message: x.message }));
    if (e.code === 11000 && clientRequestId) { // concurrent duplicate: return the winner
      const dup = await Order.findOne({ retailer: req.user.id, clientRequestId });
      if (dup) return res.status(200).json({ success: true, data: dup, message: 'Order already placed' });
    }
    logger.warn('order_failed', { retailer: req.user.id, reason: e.message });
    throw e;
  }
  await inv.log(lines.flatMap((l) => l.allocations.map((a) => ({ product: l.product, sku: l.sku, warehouse: a.warehouse, type: 'order', delta: -a.quantity, reference: { kind: 'order', id: String(orderId) }, user: req.user.id, note: 'Order placed' }))));
  await cache.invalidate();
  logger.info('order_placed', { orderId: String(orderId), retailer: req.user.id, total: subtotal, lines: lines.length });
  User.findById(req.user.id).then((retailer) => retailer && notify.orderPlaced(order, retailer));
  res.status(201).json({ success: true, data: order });
};
exports.mine = async (req, res) => res.json({ success: true, data: await Order.find({ retailer: req.user.id }).sort({ createdAt: -1 }) });
exports.all = async (req, res) => {
  const f = {}; if (req.query.status) f.status = String(req.query.status);
  if (req.user.role === 'supplier') f['items.supplier'] = req.user.id;
  const orders = await Order.find(f).sort({ createdAt: -1 }).limit(200).populate('retailer', 'name email company');
  res.json({ success: true, data: orders.map((o) => shape(o, req.user)) });
};
exports.get = async (req, res) => {
  const o = await Order.findById(req.params.id).populate('retailer', 'name email company');
  const { role, id } = req.user;
  const allowed = o && (role === 'admin' || (role === 'retailer' && String(o.retailer._id) === id) || (role === 'supplier' && o.items.some((i) => String(i.supplier) === id)));
  if (!allowed) throw new AppError('Order not found', 404);
  res.json({ success: true, data: shape(o, req.user) });
};
exports.setStatus = async (req, res) => {
  const { status } = req.body;
  if (!Order.STATUSES.includes(status)) throw new AppError('Validation failed', 400, { status: `Status must be one of: ${Order.STATUSES.join(', ')}` });
  const o = await Order.findById(req.params.id);
  if (!o || (req.user.role === 'supplier' && !o.items.some((i) => String(i.supplier) === req.user.id))) throw new AppError('Order not found', 404);
  if (req.user.role === 'supplier' && !['confirmed', 'shipped'].includes(status)) throw new AppError('Suppliers can only confirm or ship orders', 403);
  if (!Order.TRANSITIONS[o.status].includes(status)) throw new AppError(`An order that is ${o.status} cannot be changed to ${status}`, 409);
  // Compare-and-set: only one concurrent request can win the transition (so stock is restored at most once).
  const updated = await Order.findOneAndUpdate({ _id: o._id, status: o.status }, { $set: { status }, $push: { statusHistory: { status, by: req.user.id } } }, { new: true });
  if (!updated) throw new AppError('This order was just updated by someone else. Refresh and try again.', 409);
  if (status === 'cancelled') {
    for (const i of o.items) await inv.restore(i.product, i.allocations);
    await inv.log(o.items.flatMap((i) => i.allocations.map((a) => ({ product: i.product, sku: i.sku, warehouse: a.warehouse, type: 'cancellation', delta: a.quantity, reference: { kind: 'order', id: String(o._id) }, user: req.user.id, note: 'Order cancelled' }))));
  }
  await cache.invalidate();
  logger.info('order_status', { orderId: String(o._id), from: o.status, to: status, by: req.user.id });
  const out = await updated.populate('retailer', 'name email company');
  notify.orderStatus(out, out.retailer);
  res.json({ success: true, data: shape(out, req.user) });
};
