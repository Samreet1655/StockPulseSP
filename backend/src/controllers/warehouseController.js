const Warehouse = require('../models/Warehouse'), AppError = require('../utils/AppError');
exports.list = async (req, res) => res.json({ success: true, data: await Warehouse.find().sort({ name: 1 }) });
exports.create = async (req, res) => res.status(201).json({ success: true, data: await Warehouse.create(req.body) });
exports.update = async (req, res) => {
  const w = await Warehouse.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!w) throw new AppError('Warehouse not found', 404);
  res.json({ success: true, data: w });
};
