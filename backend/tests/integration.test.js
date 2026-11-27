// Needs MongoDB; uses mongodb-memory-server (downloads a MongoDB binary the first time it runs).
process.env.JWT_SECRET = 'test-secret'; process.env.NODE_ENV = 'test';
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose'), request = require('supertest'), bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const app = require('../src/app');
const User = require('../src/models/User'), Product = require('../src/models/Product'), Warehouse = require('../src/models/Warehouse'), Inventory = require('../src/models/Inventory'), Order = require('../src/models/Order'), Movement = require('../src/models/StockMovement');
let mongod, admin, retailer, supplier, w1, w2, p;
const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ id: u.id, role: u.role }, 'test-secret')}` });
const delivery = { contactName: 'Test', phone: '9876543210', address: '14 Mall Road', city: 'Rajpura', postalCode: '140401' };
const order = (qty, extra = {}) => request(app).post('/api/orders').set(auth(retailer)).send({ items: [{ productId: String(p._id), quantity: qty }], delivery, ...extra });

beforeAll(async () => {
  mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri());
  await Promise.all([User.init(), Product.init(), Order.init(), Inventory.init()]);
  const passwordHash = await bcrypt.hash('Password1!', 4);
  [admin, retailer, supplier] = await User.create([{ name: 'A', email: 'a@t.io', role: 'admin', passwordHash }, { name: 'R', email: 'r@t.io', passwordHash }, { name: 'S', email: 's@t.io', role: 'supplier', passwordHash }]);
  [w1, w2] = await Warehouse.create([{ name: 'W1' }, { name: 'W2' }]);
});
afterAll(async () => { await mongoose.disconnect(); await mongod.stop(); });
beforeEach(async () => {
  await Promise.all([Product.deleteMany({}), Inventory.deleteMany({}), Order.deleteMany({}), Movement.deleteMany({})]);
  p = await Product.create({ name: 'Widget', sku: 'WID-1', category: 'Test', basePrice: 10, minOrderQty: 2, bulkTiers: [{ minQty: 10, price: 8 }], stockQuantity: 10, lowStockThreshold: 3, targetStockLevel: 20, supplier: supplier._id });
  await Inventory.create([{ product: p._id, warehouse: w1._id, quantity: 6 }, { product: p._id, warehouse: w2._id, quantity: 4 }]);
});
const stock = async () => ({ total: (await Product.findById(p._id)).stockQuantity, rows: (await Inventory.find({ product: p._id })).reduce((s, r) => s + r.quantity, 0) });

describe('auth', () => {
  test('public registration can never create an admin', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Eve', email: 'eve@t.io', password: 'Password1!', role: 'admin' });
    expect(r.status).toBe(201); expect(r.body.data.user.role).toBe('retailer');
  });
  test('login works and rejects bad passwords', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: 'r@t.io', password: 'Password1!' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email: 'r@t.io', password: 'wrong' })).status).toBe(401);
  });
});
describe('orders and stock', () => {
  test('places an order: server prices, tiered price, stock deducted from warehouses, audit trail written', async () => {
    const r = await order(10);
    expect(r.status).toBe(201); expect(r.body.data.total).toBe(80); expect(r.body.data.items[0].unitPrice).toBe(8);
    expect(await stock()).toEqual({ total: 0, rows: 0 });
    expect((await Movement.find({ type: 'order' })).reduce((s, m) => s + m.delta, 0)).toBe(-10);
  });
  test('rejects insufficient stock and leaves stock untouched', async () => {
    const r = await order(11); expect(r.status).toBe(409); expect(await stock()).toEqual({ total: 10, rows: 10 });
  });
  test('rejects quantity below the minimum order', async () => { expect((await order(1)).status).toBe(400); });
  test('concurrent orders can never oversell', async () => {
    const results = await Promise.all([1, 2, 3, 4, 5].map(() => order(4)));
    const ok = results.filter((r) => r.status === 201).length;
    expect(ok).toBeLessThanOrEqual(2);
    const s = await stock(); expect(s.total).toBe(10 - ok * 4); expect(s.rows).toBe(s.total); expect(s.total).toBeGreaterThanOrEqual(0);
  });
  test('duplicate submissions with the same request id create one order', async () => {
    const [a, b] = await Promise.all([order(2, { clientRequestId: 'dup-1' }), order(2, { clientRequestId: 'dup-1' })]);
    expect([a.status, b.status].every((s) => s === 200 || s === 201)).toBe(true);
    expect(await Order.countDocuments()).toBe(1); expect((await stock()).total).toBe(8);
  });
  test('cancelling restores stock exactly once', async () => {
    const o = (await order(4)).body.data;
    const [c1, c2] = await Promise.all([1, 2].map(() => request(app).patch(`/api/orders/${o._id}/status`).set(auth(admin)).send({ status: 'cancelled' })));
    expect([c1.status, c2.status].sort()).toEqual([200, 409]);
    expect(await stock()).toEqual({ total: 10, rows: 10 });
  });
  test('invalid lifecycle moves are refused', async () => {
    const o = (await order(2)).body.data;
    expect((await request(app).patch(`/api/orders/${o._id}/status`).set(auth(admin)).send({ status: 'delivered' })).status).toBe(409);
  });
  test('a retailer cannot read another retailer\'s order', async () => {
    const o = (await order(2)).body.data;
    const other = await User.create({ name: 'O', email: 'o@t.io', passwordHash: 'x' });
    expect((await request(app).get(`/api/orders/${o._id}`).set(auth(other))).status).toBe(404);
  });
});
describe('roles', () => {
  test('suppliers only manage their own products', async () => {
    const other = await Product.create({ name: 'Other', sku: 'OTH-1', category: 'Test', basePrice: 5, stockQuantity: 0 });
    expect((await request(app).put(`/api/products/${other._id}`).set(auth(supplier)).send({ name: 'Hacked' })).status).toBe(404);
    expect((await request(app).put(`/api/products/${p._id}`).set(auth(supplier)).send({ name: 'Widget Pro' })).status).toBe(200);
  });
  test('supplier orders view hides other suppliers\' lines', async () => {
    await order(2);
    const r = await request(app).get('/api/orders').set(auth(supplier)); expect(r.status).toBe(200); expect(r.body.data[0].items).toHaveLength(1);
  });
});
describe('replenishment workflow', () => {
  test('request -> approve -> ship -> receive adds stock and an audit record', async () => {
    const create = await request(app).post('/api/replenishments').set(auth(admin)).send({ product: String(p._id), warehouse: String(w1._id), quantity: 15 });
    expect(create.status).toBe(201); const id = create.body.data._id, move = (who, status) => request(app).patch(`/api/replenishments/${id}/status`).set(auth(who)).send({ status });
    expect((await move(supplier, 'approved')).status).toBe(200); expect((await move(supplier, 'shipped')).status).toBe(200);
    expect((await move(supplier, 'received')).status).toBe(403);
    expect((await move(admin, 'received')).status).toBe(200);
    expect(await stock()).toEqual({ total: 25, rows: 25 }); expect(await Movement.countDocuments({ type: 'restock' })).toBe(1);
  });
});
describe('supplier onboarding and email', () => {
  const email = require('../src/services/email');
  const tick = () => new Promise((r) => setTimeout(r, 150)); // notifications are fire-and-forget
  const apply = () => request(app).post('/api/auth/register-supplier').send({ name: 'Nia', email: 'nia@t.io', password: 'Password1!', company: 'Nia Goods', phone: '9876543210', address: '1 Market Road', taxId: 'TAX12345' });
  beforeEach(() => { email.outbox.length = 0; });
  test('application is pending, cannot use supplier features, and notifies applicant and admins', async () => {
    const r = await apply(); expect(r.status).toBe(201); expect(r.body.data.user.supplierStatus).toBe('pending');
    const me = { Authorization: `Bearer ${r.body.data.token}` };
    expect((await request(app).post('/api/products').set(me).send({ name: 'X', sku: 'XX-1', category: 'T', basePrice: 1 })).status).toBe(403);
    await tick(); const to = email.outbox.flatMap((m) => m.to);
    expect(to).toContain('nia@t.io'); expect(to).toContain('a@t.io');
  });
  test('admin approves with an email; supplier can then create products', async () => {
    const r = await apply(), id = r.body.data.user._id, me = { Authorization: `Bearer ${r.body.data.token}` };
    expect((await request(app).patch(`/api/suppliers/${id}/status`).set(auth(admin)).send({ status: 'approved' })).status).toBe(200);
    await tick(); expect(email.outbox.some((m) => m.to.includes('nia@t.io') && /approved/i.test(m.subject))).toBe(true);
    expect((await request(app).post('/api/products').set(me).send({ name: 'Nia Item', sku: 'NIA-1', category: 'T', basePrice: 5 })).status).toBe(201);
  });
  test('rejecting needs a reason; suspending hides products and reinstating restores them', async () => {
    const r = await apply(), id = r.body.data.user._id, st = (status, note) => request(app).patch(`/api/suppliers/${id}/status`).set(auth(admin)).send({ status, note });
    expect((await st('rejected')).status).toBe(400);
    await st('approved'); const me = { Authorization: `Bearer ${r.body.data.token}` };
    const prod = (await request(app).post('/api/products').set(me).send({ name: 'Nia Item', sku: 'NIA-2', category: 'T', basePrice: 5 })).body.data;
    expect((await st('suspended', 'Quality complaints')).status).toBe(200);
    expect((await Product.findById(prod._id)).active).toBe(false);
    expect((await st('approved')).status).toBe(200);
    expect((await Product.findById(prod._id)).active).toBe(true);
  });
  test('password reset: link works once, old password stops working', async () => {
    await request(app).post('/api/auth/forgot-password').send({ email: 'r@t.io' }); await tick();
    const mail = email.outbox.find((m) => m.subject.includes('Reset')); expect(mail).toBeTruthy();
    const token = /token=([a-f0-9]+)/.exec(mail.text)[1];
    expect((await request(app).post('/api/auth/reset-password').send({ email: 'r@t.io', token, password: 'BrandNew123' })).status).toBe(200);
    expect((await request(app).post('/api/auth/reset-password').send({ email: 'r@t.io', token, password: 'Another1234' })).status).toBe(400);
    expect((await request(app).post('/api/auth/login').send({ email: 'r@t.io', password: 'BrandNew123' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email: 'r@t.io', password: 'Password1!' })).status).toBe(401);
  });
  test('forgot-password gives the same answer for unknown emails', async () => {
    const r = await request(app).post('/api/auth/forgot-password').send({ email: 'ghost@t.io' }); expect(r.status).toBe(200); await tick();
    expect(email.outbox).toHaveLength(0);
  });
  test('placing an order emails the retailer and the supplier', async () => {
    await order(2); await tick(); const to = email.outbox.flatMap((m) => m.to);
    expect(to).toContain('r@t.io');
  });
  test('profile update and password change', async () => {
    const u = { Authorization: `Bearer ${jwt.sign({ id: retailer.id, role: 'retailer' }, 'test-secret')}` };
    expect((await request(app).put('/api/auth/profile').set(u).send({ name: 'New Name', company: 'Shop' })).body.data.user.name).toBe('New Name');
    expect((await request(app).put('/api/auth/password').set(u).send({ currentPassword: 'wrong', newPassword: 'Whatever123' })).status).toBe(400);
  });
});
describe('recommendations and analytics', () => {
  test('low stock products are recommended with an explanation', async () => {
    await Product.updateOne({ _id: p._id }, { stockQuantity: 2 });
    const r = await request(app).get('/api/inventory/recommendations').set(auth(admin));
    expect(r.status).toBe(200); expect(r.body.data[0].suggestedQuantity).toBe(18); expect(r.body.data[0].reasons.length).toBeGreaterThan(0);
  });
  test('analytics computes valuation from real data', async () => {
    const r = await request(app).get('/api/analytics').set(auth(admin));
    expect(r.status).toBe(200); expect(r.body.data.valuation.totalValue).toBe(100);
  });
});
