// Optional Redis cache. Without REDIS_URL every call falls straight through to the database.
// Invalidation uses a version counter baked into each key: bumping it orphans all old entries
// (they expire via TTL), so no key scanning is needed.
const logger = require('../utils/logger');
let redis = null;
if (process.env.REDIS_URL && process.env.NODE_ENV !== 'test') {
  const Redis = require('ioredis');
  redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, enableOfflineQueue: false });
  redis.on('error', (e) => logger.warn('redis_error', { message: e.message }));
}
const VER = 'sp:version';
exports.enabled = () => !!redis;
exports.cached = async (key, ttl, fn) => {
  if (!redis) return fn();
  let k;
  try {
    k = `sp:${(await redis.get(VER)) || 0}:${key}`;
    const hit = await redis.get(k);
    if (hit) return JSON.parse(hit);
  } catch (e) { logger.warn('cache_read_failed', { message: e.message }); return fn(); }
  const data = await fn();
  redis.set(k, JSON.stringify(data), 'EX', ttl).catch(() => {});
  return data;
};
exports.invalidate = async () => { if (redis) { try { await redis.incr(VER); } catch (e) { logger.warn('cache_invalidate_failed', { message: e.message }); } } };
