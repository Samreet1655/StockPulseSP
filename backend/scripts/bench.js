// Usage: node scripts/bench.js [url] [requests]. Run once with REDIS_URL unset and once with it set, then compare.
const url = process.argv[2] || 'http://localhost:5000/api/products?limit=12', n = Number(process.argv[3]) || 200;
(async () => {
  const times = [];
  for (let i = 0; i < n; i++) { const t = process.hrtime.bigint(); const r = await fetch(url); await r.arrayBuffer(); times.push(Number(process.hrtime.bigint() - t) / 1e6); }
  times.sort((a, b) => a - b);
  const p = (q) => times[Math.floor(q * (times.length - 1))].toFixed(2);
  console.log(`${n} requests to ${url}\n  avg ${(times.reduce((a, b) => a + b) / n).toFixed(2)} ms | p50 ${p(0.5)} ms | p95 ${p(0.95)} ms`);
})();
