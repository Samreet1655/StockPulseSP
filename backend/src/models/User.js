const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['retailer', 'admin', 'supplier'], default: 'retailer' },
  company: { type: String, trim: true, maxlength: 120 },
  phone: { type: String, trim: true, maxlength: 30 },
  address: { type: String, trim: true, maxlength: 250 },
  // Supplier onboarding (only meaningful when role === 'supplier')
  supplierStatus: { type: String, enum: ['pending', 'approved', 'rejected', 'suspended'] },
  taxId: { type: String, trim: true, maxlength: 40 },
  statusNote: { type: String, maxlength: 500 },
  statusChangedAt: Date,
  resetTokenHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
}, { timestamps: true });
schema.set('toJSON', { transform: (d, r) => { delete r.passwordHash; delete r.resetTokenHash; delete r.resetExpires; delete r.__v; return r; } });
module.exports = mongoose.model('User', schema);
