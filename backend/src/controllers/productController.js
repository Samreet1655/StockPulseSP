const mongoose = require('mongoose');
const Product = require('../models/Product'), User = require('../models/User'), Warehouse = require('../models/Warehouse');
const AppError = require('../utils/AppError'), inv = require('../services/inventoryService'), cache = require('../services/cache');

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SORTS = { price_asc: { basePrice: 1 }, price_desc: { basePrice: -1 }, name_asc: { name: 1 }, name_desc: { name: -1 }, newest: { createdAt: -1 } };
const buildFilter = (q, { includeInactive = false, supplier } = {}) => {
  const f = includeInactive ? {} : { active: true };
  if (q.q) f.$or = [{ name: new RegExp(esc(String(q.q)), 'i') }, { sku: new RegExp(esc(String(q.q)), 'i') }];
  if (q.category) f.category = String(q.category);
  if (supplier) f.supplier = supplier;
  return f;
};
const paginate = async (q, filter, { defaultLimit = 12, populate = false } = {}) => {
  const page = Math.max(1, parseInt(q.page) || 1), limit = Math.min(100, Math.max(1, parseInt(q.limit) || defaultLimit));
  let query = Product.find(filter).sort(SORTS[q.sort] || SORTS.name_asc).skip((page - 1) * limit).limit(limit);
  if (populate) query = query.populate('supplier', 'name company');
  const [items, total] = await Promise.all([query, Product.countDocuments(filter)]);
  return { items, page, limit, total, pages: Math.ceil(total / limit) };
};
const meta = (r) => ({ page: r.page, limit: r.limit, total: r.total, pages: r.pages });
exports.buildFilter = buildFilter; exports.paginate = paginate; exports.meta = meta;
exports.scopeFor = (user) => (user.role === 'supplier' ? { supplier: user.id } : {});

exports.list = async (req, res) => {
  const key = 'products:' + JSON.stringify(Object.entries(req.query).sort());
  res.json(await cache.cached(key, 60, async () => {
    const r = await paginate(req.query, buildFilter(req.query));
    return JSON.parse(JSON.stringify({ success: true, data: r.items, meta: meta(r) }));
  }));
};
exports.categories = async (req, res) => {
  res.json(await cache.cached('categories', 120, async () => {
    const rows = await Product.aggregate([{ $match: { active: true } }, { $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
    return { success: true, data: rows.map((r) => ({ name: r._id, count: r.count })) };
  }));
};
exports.get = async (req, res) => {
  const { idOrSlug } = req.params;
  const p = mongoose.isValidObjectId(idOrSlug) ? await Product.findById(idOrSlug) : await Product.findOne({ slug: idOrSlug });
  if (!p || !p.active) throw new AppError('Product not found', 404);
  res.json({ success: true, data: p });
};

async function checkSupplier(id) {
  if (id && !(await User.exists({ _id: id, role: 'supplier', supplierStatus: 'approved' }))) throw new AppError('Validation failed', 400, { supplier: 'Choose a valid supplier' });
}
exports.create = async (req, res) => {
  const { stockQuantity, ...data } = req.body, isSupplier = req.user.role === 'supplier';
  if (isSupplier) data.supplier = req.user.id; else await checkSupplier(data.supplier);
  const p = await Product.create({ ...data, stockQuantity: 0 });
  if (!isSupplier && stockQuantity > 0) { // initial stock goes to the oldest active warehouse
    const w = await Warehouse.findOne({ active: true }).sort({ createdAt: 1 });
    if (w) await inv.setStock(p._id, w._id, stockQuantity, req.user.id, 'Initial stock');
  }
  await cache.invalidate();
  res.status(201).json({ success: true, data: await Product.findById(p._id) });
};
async function owned(req) {
  const p = await Product.findById(req.params.id);
  if (!p || (req.user.role === 'supplier' && String(p.supplier) !== req.user.id)) throw new AppError('Product not found', 404);
  return p;
}
exports.update = async (req, res) => {
  const p = await owned(req);
  const { stockQuantity, ...data } = req.body; // stock changes only via inventory endpoints
  if (req.user.role === 'supplier') delete data.supplier; else if (data.supplier !== undefined) await checkSupplier(data.supplier);
  p.set(data); await p.save();
  await cache.invalidate();
  res.json({ success: true, data: p });
};
exports.deactivate = async (req, res) => { // soft delete keeps order history intact
  const p = await owned(req); p.active = false; await p.save();
  await cache.invalidate();
  res.json({ success: true, data: p, message: 'Product deactivated' });
};
