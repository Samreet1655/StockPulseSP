const { z } = require('zod');
const t = z.string().trim();
const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
const int = (min, msg) => z.coerce.number({ invalid_type_error: msg }).int(msg).min(min, msg);
const opt = (max) => t.max(max).optional();

exports.register = z.object({ name: t.min(2, 'Name must be at least 2 characters').max(80), email: t.email('Enter a valid email address').toLowerCase(), password: z.string().min(8, 'Password must be at least 8 characters').max(100), company: opt(120), phone: opt(30), address: opt(250) });
exports.login = z.object({ email: t.email('Enter a valid email address').toLowerCase(), password: z.string().min(1, 'Password is required') });

exports.registerSupplier = exports.register.extend({
  company: t.min(2, 'Company name is required').max(120),
  phone: t.regex(/^[0-9+()\-\s]{7,20}$/, 'Enter a valid phone number'),
  address: t.min(5, 'Business address is required').max(250),
  taxId: t.min(5, 'Enter your tax or business registration number').max(40),
});
exports.profile = z.object({ name: t.min(2, 'Name must be at least 2 characters').max(80), company: opt(120), phone: opt(30), address: opt(250) });
exports.password = z.object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword: z.string().min(8, 'New password must be at least 8 characters').max(100) });
exports.forgot = z.object({ email: t.email('Enter a valid email address').toLowerCase() });
exports.reset = z.object({ email: t.email('Enter a valid email address').toLowerCase(), token: t.min(10, 'Reset link is invalid').max(200), password: z.string().min(8, 'Password must be at least 8 characters').max(100) });
exports.supplierStatus = z.object({ status: z.enum(['approved', 'rejected', 'suspended'], { errorMap: () => ({ message: 'Choose a valid status' }) }), note: opt(500) });

const product = z.object({
  name: t.min(2, 'Name is required').max(120), sku: t.min(2, 'SKU is required').max(40), category: t.min(1, 'Category is required').max(60),
  description: t.max(2000).optional(), basePrice: z.coerce.number({ invalid_type_error: 'Price must be a number' }).positive('Price must be greater than 0'),
  minOrderQty: int(1, 'Minimum order must be a whole number of 1 or more').default(1),
  bulkTiers: z.array(z.object({ minQty: int(2, 'Tier quantity must be 2 or more'), price: z.coerce.number().positive('Tier price must be above 0') })).max(6).default([]),
  stockQuantity: int(0, 'Stock must be a whole number of 0 or more').optional(),
  lowStockThreshold: int(0, 'Threshold must be 0 or more').default(10), targetStockLevel: int(1, 'Target must be 1 or more').default(50),
  images: z.array(t.max(500)).max(6).default([]), active: z.boolean().default(true),
  supplier: z.preprocess((v) => (v === '' ? null : v), oid.nullish()),
});
exports.productCreate = product;
exports.productUpdate = product.partial();
exports.stockSet = z.object({ quantity: int(0, 'Stock must be a whole number of 0 or more') });
exports.warehouse = z.object({ name: t.min(2, 'Name is required').max(80), location: opt(160), active: z.boolean().optional() });
exports.orderCreate = z.object({
  items: z.array(z.object({ productId: oid, quantity: int(1, 'Quantity must be a whole number of 1 or more') })).min(1, 'Your cart is empty').max(100),
  delivery: z.object({ contactName: t.min(2, 'Contact name is required').max(80), company: opt(120), phone: t.regex(/^[0-9+()\-\s]{7,20}$/, 'Enter a valid phone number'), address: t.min(5, 'Street address is required').max(250), city: t.min(1, 'City is required').max(80), postalCode: t.min(1, 'Postal code is required').max(20), notes: opt(500) }),
  clientRequestId: t.max(100).optional(),
});
exports.statusChange = z.object({ status: t.min(1, 'Status is required') });
exports.replenishmentCreate = z.object({ product: oid, warehouse: oid, quantity: int(1, 'Quantity must be 1 or more'), note: opt(500) });
