const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken'), crypto = require('crypto');
const User = require('../models/User'), AppError = require('../utils/AppError'), logger = require('../utils/logger'), notify = require('../services/notifications'), { appUrl } = require('../services/email');
const sign = (u) => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const ensureFree = async (email) => { if (await User.findOne({ email })) throw new AppError('An account with this email already exists', 409, { email: 'Email already registered' }); };

exports.register = async (req, res) => {
  const { name, email, password, company, phone, address } = req.body; // "role" is stripped by the schema
  await ensureFree(email);
  const user = await User.create({ name, email, company, phone, address, role: 'retailer', passwordHash: await bcrypt.hash(password, 12) });
  notify.welcome(user);
  res.status(201).json({ success: true, data: { user, token: sign(user) } });
};
// Supplier applications start as "pending" and have no supplier powers until an admin approves them.
exports.registerSupplier = async (req, res) => {
  const { name, email, password, company, phone, address, taxId } = req.body;
  await ensureFree(email);
  const user = await User.create({ name, email, company, phone, address, taxId, role: 'supplier', supplierStatus: 'pending', statusChangedAt: new Date(), passwordHash: await bcrypt.hash(password, 12) });
  logger.info('supplier_applied', { id: String(user._id), company });
  notify.supplierApplied(user);
  res.status(201).json({ success: true, data: { user, token: sign(user) } });
};
exports.login = async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
    logger.warn('auth_failed', { email: req.body.email, ip: req.ip });
    throw new AppError('Incorrect email or password', 401);
  }
  res.json({ success: true, data: { user, token: sign(user) } });
};
exports.me = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new AppError('User no longer exists', 401);
  res.json({ success: true, data: { user } });
};
exports.updateProfile = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw new AppError('User no longer exists', 401);
  const { name, company, phone, address } = req.body;
  if (user.role === 'supplier' && !company) throw new AppError('Validation failed', 400, { company: 'Company name is required for suppliers' });
  user.set({ name, company, phone, address }); await user.save();
  res.json({ success: true, data: { user } });
};
exports.changePassword = async (req, res) => {
  const user = await User.findById(req.user.id).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) throw new AppError('Validation failed', 400, { currentPassword: 'Current password is incorrect' });
  user.passwordHash = await bcrypt.hash(req.body.newPassword, 12); await user.save();
  logger.info('password_changed', { id: String(user._id) });
  notify.passwordChanged(user);
  res.json({ success: true, message: 'Password updated' });
};
// Always answers the same way, so it cannot be used to discover which emails have accounts.
exports.forgotPassword = async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, { resetTokenHash: sha(token), resetExpires: new Date(Date.now() + 60 * 60 * 1000) });
    notify.passwordReset(user, `${appUrl()}/reset-password?email=${encodeURIComponent(user.email)}&token=${token}`);
  }
  res.json({ success: true, message: 'If an account exists for that email, a reset link has been sent.' });
};
exports.resetPassword = async (req, res) => {
  const { email, token, password } = req.body;
  const user = await User.findOne({ email }).select('+resetTokenHash +resetExpires');
  const ok = user && user.resetTokenHash && user.resetExpires > new Date() && crypto.timingSafeEqual(Buffer.from(sha(token)), Buffer.from(user.resetTokenHash));
  if (!ok) throw new AppError('This reset link is invalid or has expired. Request a new one.', 400);
  user.passwordHash = await bcrypt.hash(password, 12); user.resetTokenHash = undefined; user.resetExpires = undefined; await user.save();
  logger.info('password_reset', { id: String(user._id) });
  notify.passwordChanged(user);
  res.json({ success: true, message: 'Password updated. You can log in now.' });
};
// Dropdown for admins: only approved suppliers can be assigned products.
exports.suppliers = async (req, res) => res.json({ success: true, data: await User.find({ role: 'supplier', supplierStatus: 'approved' }).select('name company email').sort({ name: 1 }) });
