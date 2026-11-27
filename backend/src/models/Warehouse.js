const mongoose = require('mongoose');
module.exports = mongoose.model('Warehouse', new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  location: { type: String, trim: true, maxlength: 160, default: '' },
  active: { type: Boolean, default: true },
}, { timestamps: true }));
