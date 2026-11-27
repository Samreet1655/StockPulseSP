const mongoose = require('mongoose');
const s = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  sku: String,
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  type: { type: String, enum: ['order', 'cancellation', 'adjustment', 'restock'], required: true },
  delta: { type: Number, required: true },
  reference: { kind: String, id: String },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  note: String,
}, { timestamps: { createdAt: true, updatedAt: false } });
s.index({ product: 1, createdAt: -1 });
s.index({ createdAt: -1 });
module.exports = mongoose.model('StockMovement', s);
