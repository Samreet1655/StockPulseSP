const Product = require('../models/Product'), Inventory = require('../models/Inventory'), Warehouse = require('../models/Warehouse'), Movement = require('../models/StockMovement');
const AppError = require('../utils/AppError'), inv = require('../services/inventoryService'), cache = require('../services/cache'), rec = require('../services/recommendationService');
const { buildFilter, paginate, meta, scopeFor } = require('./productController');
const scopeKey = (u) => (u.role === 'supplier' ? u.id : 'all');

exports.summary = async (req, res) => {
  const match = { active: true, ...(req.user.role === 'supplier' && { supplier: inv.toObjectId(req.user.id) }) };
  res.json(await cache.cached(`summary:${scopeKey(req.user)}`, 30, async () => {
    const [r] = await Product.aggregate([{ $match: match }, { $group: { _id: null, totalProducts: { $sum: 1 }, totalUnits: { $sum: '$stockQuantity' },
      outOfStock: { $sum: { $cond: [{ $lte: ['$stockQuantity', 0] }, 1, 0] } },
      lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$stockQuantity', 0] }, { $lte: ['$stockQuantity', '$lowStockThreshold'] }] }, 1, 0] } } } }]);
    return { success: true, data: r || { totalProducts: 0, totalUnits: 0, outOfStock: 0, lowStock: 0 } };
  }));
};
exports.lowStock = async (req, res) => {
  const items = await Product.find({ active: true, ...scopeFor(req.user), $expr: { $lte: ['$stockQuantity', '$lowStockThreshold'] } }).sort({ stockQuantity: 1 });
  res.json({ success: true, data: items });
};
exports.manageProducts = async (req, res) => { // includes inactive products, scoped for suppliers
  const r = await paginate(req.query, buildFilter(req.query, { includeInactive: true, supplier: scopeFor(req.user).supplier }), { defaultLimit: 15, populate: true });
  res.json({ success: true, data: r.items, meta: meta(r) });
};
exports.productStock = async (req, res) => {
  const [rows, warehouses] = await Promise.all([Inventory.find({ product: req.params.id }), Warehouse.find({ active: true }).sort({ name: 1 })]);
  const by = new Map(rows.map((r) => [String(r.warehouse), r.quantity]));
  res.json({ success: true, data: warehouses.map((w) => ({ warehouse: w, quantity: by.get(String(w._id)) || 0 })) });
};
exports.setWarehouseStock = async (req, res) => {
  const w = await Warehouse.findById(req.params.warehouseId);
  if (!w) throw new AppError('Warehouse not found', 404);
  const delta = await inv.setStock(req.params.id, w._id, req.body.quantity, req.user.id);
  if (delta === null) throw new AppError('Product not found', 404);
  await cache.invalidate();
  res.json({ success: true, data: await Product.findById(req.params.id), delta });
};
exports.movements = async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1), limit = 25, f = req.query.product ? { product: req.query.product } : {};
  const [items, total] = await Promise.all([Movement.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('warehouse', 'name').populate('user', 'name'), Movement.countDocuments(f)]);
  res.json({ success: true, data: items, meta: { page, limit, total, pages: Math.ceil(total / limit) } });
};
exports.recommendations = async (req, res) => res.json({ success: true, data: await rec.compute(scopeFor(req.user)) });
