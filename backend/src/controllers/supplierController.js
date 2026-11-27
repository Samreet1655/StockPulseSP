const User = require('../models/User'), Product = require('../models/Product');
const AppError = require('../utils/AppError'), cache = require('../services/cache'), logger = require('../utils/logger'), notify = require('../services/notifications');
const FLOW = { pending: ['approved', 'rejected'], approved: ['suspended'], rejected: ['approved'], suspended: ['approved'] };

exports.list = async (req, res) => {
  const f = { role: 'supplier' }; if (req.query.status) f.supplierStatus = String(req.query.status);
  const [users, grouped] = await Promise.all([User.find(f).sort({ createdAt: -1 }), User.aggregate([{ $match: { role: 'supplier' } }, { $group: { _id: '$supplierStatus', n: { $sum: 1 } } }])]);
  const counts = await Product.aggregate([{ $match: { supplier: { $in: users.map((u) => u._id) } } }, { $group: { _id: '$supplier', n: { $sum: 1 } } }]);
  const by = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json({ success: true, data: users.map((u) => ({ ...u.toJSON(), productCount: by.get(String(u._id)) || 0 })), meta: { counts: Object.fromEntries(grouped.map((g) => [g._id, g.n])) } });
};
exports.setStatus = async (req, res) => {
  const { status, note } = req.body;
  const u = await User.findOne({ _id: req.params.id, role: 'supplier' });
  if (!u) throw new AppError('Supplier not found', 404);
  if (!FLOW[u.supplierStatus]?.includes(status)) throw new AppError(`A ${u.supplierStatus} supplier cannot be changed to ${status}`, 409);
  if (['rejected', 'suspended'].includes(status) && !note) throw new AppError('Validation failed', 400, { note: 'Give a short reason. The supplier will see it.' });
  const prev = u.supplierStatus;
  const upd = await User.findOneAndUpdate({ _id: u._id, supplierStatus: prev }, { supplierStatus: status, statusNote: note || '', statusChangedAt: new Date() }, { new: true });
  if (!upd) throw new AppError('This supplier was just updated by someone else. Refresh and try again.', 409);
  if (status === 'suspended') await Product.updateMany({ supplier: u._id, active: true }, { active: false, deactivatedBySuspension: true });
  if (status === 'approved' && prev === 'suspended') await Product.updateMany({ supplier: u._id, deactivatedBySuspension: true }, { active: true, deactivatedBySuspension: false });
  await cache.invalidate();
  logger.info('supplier_status', { id: String(u._id), from: prev, to: status, by: req.user.id });
  notify.supplierDecision(upd, status, note);
  res.json({ success: true, data: upd });
};
