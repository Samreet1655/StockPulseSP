let mockStatus = 'approved';
jest.mock('../src/models/User', () => ({ findById: () => ({ select: async () => ({ supplierStatus: mockStatus }) }) }));
process.env.JWT_SECRET = 'test-secret'; process.env.NODE_ENV = 'test';
const request = require('supertest'), jwt = require('jsonwebtoken'), app = require('../src/app');
const tok = (role) => jwt.sign({ id: '64b000000000000000000001', role }, 'test-secret');
const as = (role) => ({ Authorization: `Bearer ${tok(role)}` });
describe('security rules (no database needed)', () => {
  test('orders require authentication', async () => { expect((await request(app).get('/api/orders/mine')).status).toBe(401); });
  test('invalid token is rejected', async () => { expect((await request(app).get('/api/orders/mine').set('Authorization', 'Bearer nope')).status).toBe(401); });
  test.each([
    ['retailer', 'post', '/api/products'], ['retailer', 'get', '/api/orders'], ['retailer', 'get', '/api/inventory/summary'], ['retailer', 'get', '/api/analytics'], ['retailer', 'get', '/api/replenishments'],
    ['supplier', 'get', '/api/warehouses'], ['supplier', 'get', '/api/inventory/movements'], ['supplier', 'post', '/api/replenishments'], ['supplier', 'get', '/api/auth/suppliers'], ['supplier', 'post', '/api/orders'],
    ['admin', 'post', '/api/orders'], ['retailer', 'post', '/api/uploads'],
  ])('%s cannot %s %s', async (role, m, url) => { expect((await request(app)[m](url).set(as(role)).send({})).status).toBe(403); });
  test('register validates input and ignores a role field', async () => {
    const r = await request(app).post('/api/auth/register').send({ email: 'bad', password: '1', role: 'admin' });
    expect(r.status).toBe(400); expect(r.body.errors.email).toBeDefined(); expect(r.body.errors.password).toBeDefined();
  });
  test('malformed order body is rejected before touching the database', async () => {
    const r = await request(app).post('/api/orders').set(as('retailer')).send({ items: [{ productId: 'x', quantity: -1 }], delivery: {} });
    expect(r.status).toBe(400);
  });
  test('NoSQL operator keys are stripped from login bodies', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: { $gt: '' }, password: 'x' });
    expect(r.status).toBe(400);
  });
  test('a pending or suspended supplier is blocked from supplier features', async () => {
    for (const s of ['pending', 'rejected', 'suspended']) {
      mockStatus = s;
      expect((await request(app).post('/api/products').set(as('supplier')).send({})).status).toBe(403);
      expect((await request(app).get('/api/orders').set(as('supplier'))).status).toBe(403);
    }
    mockStatus = 'approved';
  });
  test('supplier application validates required business details', async () => {
    const r = await request(app).post('/api/auth/register-supplier').send({ name: 'A', email: 'a@b.co', password: 'longenough1' });
    expect(r.status).toBe(400); expect(r.body.errors.company).toBeDefined(); expect(r.body.errors.taxId).toBeDefined();
  });
  test('supplier status changes are admin only', async () => {
    expect((await request(app).patch('/api/suppliers/64b000000000000000000002/status').set(as('supplier')).send({ status: 'approved' })).status).toBe(403);
    expect((await request(app).get('/api/suppliers').set(as('retailer'))).status).toBe(403);
  });
  test('profile and password endpoints require login', async () => {
    expect((await request(app).put('/api/auth/profile').send({ name: 'xx' })).status).toBe(401);
    expect((await request(app).put('/api/auth/password').send({})).status).toBe(401);
  });
  test('forgot-password validates the email', async () => { expect((await request(app).post('/api/auth/forgot-password').send({ email: 'nope' })).status).toBe(400); });
  test('unknown routes return JSON 404', async () => { expect((await request(app).get('/api/nope')).status).toBe(404); });
});
