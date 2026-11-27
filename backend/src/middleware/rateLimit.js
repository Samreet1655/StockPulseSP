const rateLimit = require('express-rate-limit');
// Slows down password guessing and email abuse on public auth endpoints.
module.exports = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, skip: () => process.env.NODE_ENV === 'test', message: { success: false, message: 'Too many attempts. Please wait a few minutes and try again.' } });
