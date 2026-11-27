// One function per business event. Every function is safe to call without await.
const User = require('../models/User'), logger = require('../utils/logger');
const { send, render, esc, appUrl } = require('./email');
const money = (n) => `$${Number(n).toFixed(2)}`;
const short = (id) => String(id).slice(-8).toUpperCase();
const safe = (fn) => async (...a) => { try { await fn(...a); } catch (e) { logger.error('notification_failed', { fn: fn.name, message: e.message }); } };
const admins = async () => (await User.find({ role: 'admin' }).select('email')).map((u) => u.email);

exports.welcome = safe(async function welcome(u) {
  const m = render({ title: `Welcome, ${esc(u.name)}`, intro: 'Your StockPulse retailer account is ready. Browse the catalogue, compare bulk prices and place your first order.', cta: { label: 'Browse products', url: `${appUrl()}/products` } });
  await send({ to: u.email, subject: 'Welcome to StockPulse', ...m });
});
exports.supplierApplied = safe(async function supplierApplied(u) {
  const mine = render({ title: 'We received your supplier application', intro: `Thanks, ${esc(u.name)}. Our team will review ${esc(u.company)} shortly. You can log in at any time to check the status. You will also get an email when a decision is made.` });
  await send({ to: u.email, subject: 'Your StockPulse supplier application', ...mine });
  const theirs = render({ title: 'New supplier application', intro: 'A company has applied to sell on StockPulse and is waiting for review.', rows: [['Company', esc(u.company)], ['Contact', esc(u.name)], ['Email', esc(u.email)], ['Phone', esc(u.phone)], ['Tax ID', esc(u.taxId)]], cta: { label: 'Review application', url: `${appUrl()}/admin/suppliers` } });
  await send({ to: await admins(), subject: `New supplier application: ${u.company}`, ...theirs });
});
exports.supplierDecision = safe(async function supplierDecision(u, status, note) {
  const copy = {
    approved: ['Your supplier account is approved', 'You can now log in, add your products and receive orders and restock requests.', 'Open your dashboard', '/admin'],
    rejected: ['Your supplier application was not approved', 'Unfortunately we could not approve your application at this time.', null],
    suspended: ['Your supplier account has been suspended', 'Your products are hidden from the storefront and you cannot receive new orders until the account is reinstated.', null],
  }[status];
  const m = render({ title: copy[0], intro: copy[1], rows: note ? [['Note from the team', esc(note)]] : [], cta: copy[2] ? { label: copy[2], url: `${appUrl()}${copy[3]}` } : undefined, outro: status === 'approved' ? undefined : 'If you think this is a mistake, reply to this email or contact support.' });
  await send({ to: u.email, subject: copy[0], ...m });
});
exports.orderPlaced = safe(async function orderPlaced(order, retailer) {
  const rows = order.items.map((i) => [`${esc(i.name)} × ${i.quantity}`, money(i.lineTotal)]);
  const m = render({ title: `Order #${short(order._id)} received`, intro: `Thanks, ${esc(retailer.name)}. We reserved your stock and sent the order to the suppliers for confirmation.`, rows: [...rows, ['Total', money(order.total)]], cta: { label: 'View order', url: `${appUrl()}/orders/${order._id}` } });
  await send({ to: retailer.email, subject: `StockPulse order #${short(order._id)}`, ...m });
  const ids = [...new Set(order.items.map((i) => String(i.supplier)).filter((s) => s !== 'undefined' && s !== 'null'))];
  const sups = await User.find({ _id: { $in: ids }, supplierStatus: 'approved' });
  for (const s of sups) {
    const mine = order.items.filter((i) => String(i.supplier) === String(s._id));
    const sm = render({ title: 'You have a new order', intro: `Order #${short(order._id)} includes ${mine.length} of your product${mine.length > 1 ? 's' : ''}. Please confirm it from your dashboard.`, rows: mine.map((i) => [`${esc(i.name)} × ${i.quantity}`, money(i.lineTotal)]), cta: { label: 'Open orders', url: `${appUrl()}/admin/orders` } });
    await send({ to: s.email, subject: `New order #${short(order._id)}`, ...sm });
  }
});
exports.orderStatus = safe(async function orderStatus(order, retailer) {
  const text = { confirmed: 'has been confirmed by the supplier.', shipped: 'is on its way.', delivered: 'has been delivered.', cancelled: 'was cancelled and the reserved stock has been released.' }[order.status];
  if (!text || !retailer?.email) return;
  const m = render({ title: `Order #${short(order._id)} ${order.status}`, intro: `Your order ${text}`, cta: { label: 'View order', url: `${appUrl()}/orders/${order._id}` } });
  await send({ to: retailer.email, subject: `Order #${short(order._id)} is ${order.status}`, ...m });
});
exports.replenishmentRequested = safe(async function replenishmentRequested(r) {
  const s = await User.findById(r.supplier);
  if (!s) return;
  const m = render({ title: 'New restock request', intro: 'A warehouse needs more stock of one of your products.', rows: [['Product', `${esc(r.productName)} (${esc(r.sku)})`], ['Quantity', r.quantity], ['Reason', esc(r.reason)], ...(r.note ? [['Note', esc(r.note)]] : [])], cta: { label: 'Review request', url: `${appUrl()}/admin/replenishment` } });
  await send({ to: s.email, subject: `Restock request: ${r.productName}`, ...m });
});
exports.replenishmentUpdated = safe(async function replenishmentUpdated(r) {
  const toSupplier = r.status === 'received' || r.status === 'cancelled', who = await User.findById(toSupplier ? r.supplier : r.requestedBy);
  if (!who) return;
  const m = render({ title: `Restock request ${r.status}`, intro: `The request for ${esc(r.productName)} (${r.quantity} units) is now ${r.status}.`, cta: { label: 'Open replenishment', url: `${appUrl()}/admin/replenishment` } });
  await send({ to: who.email, subject: `Restock ${r.status}: ${r.productName}`, ...m });
});
exports.passwordReset = safe(async function passwordReset(u, link) {
  const m = render({ title: 'Reset your password', intro: 'We received a request to reset your StockPulse password. This link works for one hour.', cta: { label: 'Choose a new password', url: link }, outro: 'If you did not ask for this, ignore this email. Your password stays the same.' });
  await send({ to: u.email, subject: 'Reset your StockPulse password', ...m });
});
exports.passwordChanged = safe(async function passwordChanged(u) {
  const m = render({ title: 'Your password was changed', intro: 'The password for your StockPulse account was just changed. If this was not you, reset your password immediately.', cta: { label: 'Reset password', url: `${appUrl()}/forgot-password` } });
  await send({ to: u.email, subject: 'Your StockPulse password was changed', ...m });
});
