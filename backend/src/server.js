require('dotenv').config();
const app = require('./app'), connectDB = require('./config/db'), mongoose = require('mongoose'), logger = require('./utils/logger');
if (!process.env.JWT_SECRET) { console.error('JWT_SECRET is required (see .env.example)'); process.exit(1); }
connectDB().then(() => {
  const server = app.listen(process.env.PORT || 5000, () => logger.info('api_started', { port: process.env.PORT || 5000 }));
  const stop = () => server.close(async () => { await mongoose.disconnect(); process.exit(0); });
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}).catch((e) => { logger.error('startup_failed', { message: e.message }); console.error('Startup failed:', e.message); process.exit(1); });
