const mongoose = require('mongoose');
const STATUSES = ['requested', 'approved', 'shipped', 'received', 'rejected', 'cancelled'];
const s = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: String, sku: String,
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  quantity: { type: Number, required: true, min: 1 },
  status: { type: String, enum: STATUSES, default: 'requested', index: true },
  reason: String, note: { type: String, maxlength: 500 },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  history: [{ _id: false, status: String, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now } }],
}, { timestamps: true });
module.exports = mongoose.model('ReplenishmentRequest', s);
module.exports.STATUSES = STATUSES;
