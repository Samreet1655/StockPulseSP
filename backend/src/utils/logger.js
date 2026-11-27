const winston = require('winston');
const SENSITIVE = ['password', 'passwordhash', 'token', 'authorization', 'secret'];
const redact = winston.format((info) => { for (const k of Object.keys(info)) if (SENSITIVE.includes(k.toLowerCase())) info[k] = '[redacted]'; return info; });
module.exports = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(redact(), winston.format.timestamp(), winston.format.json()),
  transports: [new winston.transports.Console({ silent: process.env.NODE_ENV === 'test' })],
});
