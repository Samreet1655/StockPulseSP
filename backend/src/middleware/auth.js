const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError'), User = require('../models/User');
exports.protect = (req, res, next) => {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return next(new AppError('Authentication required', 401));
  try {
    const p = jwt.verify(h.slice(7), process.env.JWT_SECRET);
    req.user = { id: p.id, role: p.role };
    next();
  } catch { next(new AppError('Invalid or expired token', 401)); }
};
// Suppliers may only use staff features once an admin has approved them (checked against the database, not the token).
exports.approvedSupplier = async (req, res, next) => {
  if (req.user.role !== 'supplier') return next();
  try {
    const u = await User.findById(req.user.id).select('supplierStatus statusNote');
    if (u && u.supplierStatus === 'approved') return next();
    next(new AppError(u ? `Your supplier account is ${u.supplierStatus}.` : 'Account not found', 403));
  } catch (e) { next(e); }
};
exports.restrictTo = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : next(new AppError('You do not have permission to do this', 403));
