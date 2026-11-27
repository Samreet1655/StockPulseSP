// All stock changes go through here so Inventory rows, Product.stockQuantity and the audit trail stay consistent.
const mongoose = require('mongoose');
const Inventory = require('../models/Inventory'), Product = require('../models/Product'), Movement = require('../models/StockMovement');
const logger = require('../utils/logger');

const sum = (a) => a.reduce((s, x) => s + x.quantity, 0);
async function putBack(productId, allocs) { // rows only
  for (const a of allocs) await Inventory.updateOne({ product: productId, warehouse: a.warehouse }, { $inc: { quantity: a.quantity } }, { upsert: true });
}
// Take qty from warehouses using atomic conditional decrements. Returns allocations, or null if stock is insufficient.
exports.deduct = async (productId, qty) => {
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = await Inventory.find({ product: productId, quantity: { $gt: 0 } }).sort({ quantity: -1 });
    if (sum(rows) < qty) return null;
    let remaining = qty; const taken = [];
    for (const row of rows) {
      if (!remaining) break;
      const take = Math.min(row.quantity, remaining);
      if (await Inventory.findOneAndUpdate({ _id: row._id, quantity: { $gte: take } }, { $inc: { quantity: -take } })) { taken.push({ warehouse: row.warehouse, quantity: take }); remaining -= take; }
    }
    if (!remaining) { await Product.updateOne({ _id: productId }, { $inc: { stockQuantity: -qty } }); return taken; }
    await putBack(productId, taken); // lost a race with another order: undo and retry
  }
  return null;
};
exports.restore = async (productId, allocs) => {
  await putBack(productId, allocs);
  await Product.updateOne({ _id: productId }, { $inc: { stockQuantity: sum(allocs) } });
};
exports.log = async (entries) => {
  if (!entries.length) return;
  await Movement.insertMany(entries);
  for (const e of entries) logger.info('stock_movement', { sku: e.sku, type: e.type, delta: e.delta, warehouse: String(e.warehouse), ref: e.reference });
};
exports.setStock = async (productId, warehouseId, quantity, userId, note = 'Manual adjustment') => {
  const product = await Product.findById(productId);
  if (!product) return null;
  const before = await Inventory.findOneAndUpdate({ product: productId, warehouse: warehouseId }, { $set: { quantity } }, { upsert: true, new: false });
  const delta = quantity - (before ? before.quantity : 0);
  if (delta) { await Product.updateOne({ _id: productId }, { $inc: { stockQuantity: delta } }); await exports.log([{ product: productId, sku: product.sku, warehouse: warehouseId, type: 'adjustment', delta, user: userId, note }]); }
  return delta;
};
exports.receive = async (productId, warehouseId, quantity, reference, userId) => {
  const product = await Product.findById(productId);
  await Inventory.updateOne({ product: productId, warehouse: warehouseId }, { $inc: { quantity } }, { upsert: true });
  await Product.updateOne({ _id: productId }, { $inc: { stockQuantity: quantity } });
  await exports.log([{ product: productId, sku: product?.sku, warehouse: warehouseId, type: 'restock', delta: quantity, reference, user: userId, note: 'Replenishment received' }]);
};
exports.toObjectId = (id) => new mongoose.Types.ObjectId(String(id));
