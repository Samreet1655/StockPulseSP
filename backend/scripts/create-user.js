// Creates a real account without the website. Use this for the FIRST admin on a production database.
// Usage:  NEW_USER_PASSWORD='secret123' node scripts/create-user.js "Full Name" email@example.com admin
//   role: admin | retailer | supplier (suppliers created here are already approved)
// The password is read from NEW_USER_PASSWORD (preferred, keeps it out of shell history) or the 4th argument.
require('dotenv').config();
const bcrypt = require('bcryptjs'), mongoose = require('mongoose');
const User = require('../src/models/User');
const [name, email, role = 'admin', argPw] = process.argv.slice(2), password = process.env.NEW_USER_PASSWORD || argPw;
if (!name || !email || !password || !['admin', 'retailer', 'supplier'].includes(role)) { console.log('Usage: NEW_USER_PASSWORD=... node scripts/create-user.js "Name" email [admin|retailer|supplier]'); process.exit(1); }
if (password.length < 8) { console.error('Password must be at least 8 characters'); process.exit(1); }
(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const extra = role === 'supplier' ? { supplierStatus: 'approved', company: name } : {};
  const u = await User.create({ name, email, role, ...extra, passwordHash: await bcrypt.hash(password, 12) });
  console.log(`Created ${u.role}: ${u.email}`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e.code === 11000 ? 'That email already exists' : e.message); process.exit(1); });
