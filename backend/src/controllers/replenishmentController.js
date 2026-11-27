const R = require('../models/ReplenishmentRequest'), Product = require('../models/Product'), Warehouse = require('../models/Warehouse');
const AppError = require('../utils/AppError'), notify = require('../services/notifications'), inv = require('../services/inventoryService'), cache = require('../services/cache'), logger = require('../utils/logger');
// status -> next status -> roles allowed to make the move
const FLOW = { requested: { approved: ['supplier', 'admin'], rejected: ['supplier', 'admin'], cancelled: ['admin'] }, approved: { shipped: ['supplier', 'admin'], cancelled: ['admin'] }, shipped: { received: ['admin'] } };
const pop = (q) => q.populate('warehouse', 'name').populate('supplier', 'name company');

exports.list = async (req, res) => {
  const f = req.user.role === 'supplier' ? { supplier: req.user.id } : {};
  if (req.query.status) f.status = String(req.query.status);
  res.json({ success: true, data: await pop(R.find(f).sort({ createdAt: -1 }).limit(200)) });
};
exports.create = async (req, res) => {
  const { product, warehouse, quantity, note } = req.body;
  const p = await Product.findById(product), w = await Warehouse.findOne({ _id: warehouse, active: true });
  if (!p) throw new AppError('Product not found', 404);
  if (!w) throw new AppError('Warehouse not found', 404);
  if (!p.supplier) throw new AppError('Assign a supplier to this product before requesting stock', 400);
  const r = await R.create({ product: p._id, productName: p.name, sku: p.sku, supplier: p.supplier, warehouse: w._id, quantity, note, reason: p.restockReason || 'Requested manually', requestedBy: req.user.id, history: [{ status: 'requested', by: req.user.id }] });
  logger.info('replenishment_requested', { id: String(r._id), sku: p.sku, quantity });
  notify.replenishmentRequested(r);
  res.status(201).json({ success: true, data: await pop(R.findById(r._id)) });
};
exports.setStatus = async (req, res) => {
  const { status } = req.body;
  const r = await R.findById(req.params.id);
  if (!r || (req.user.role === 'supplier' && String(r.supplier) !== req.user.id)) throw new AppError('Request not found', 404);
  const roles = FLOW[r.status]?.[status];
  if (!roles) throw new AppError(`A request that is ${r.status} cannot be changed to ${status}`, 409);
  if (!roles.includes(req.user.role)) throw new AppError('You do not have permission to make this change', 403);
  const u = await R.findOneAndUpdate({ _id: r._id, status: r.status }, { $set: { status }, $push: { history: { status, by: req.user.id } } }, { new: true });
  if (!u) throw new AppError('This request was just updated by someone else. Refresh and try again.', 409);
  if (status === 'received') { await inv.receive(r.product, r.warehouse, r.quantity, { kind: 'replenishment', id: String(r._id) }, req.user.id); await cache.invalidate(); }
  logger.info('replenishment_status', { id: String(r._id), from: r.status, to: status, by: req.user.id });
  notify.replenishmentUpdated(u);
  res.json({ success: true, data: await pop(R.findById(r._id)) });
};
