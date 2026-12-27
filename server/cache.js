// Cloud Redis (rediss:// TLS) & local Redis (redis://) cache layer with in-memory fallback.
import Redis from 'ioredis';

const REDIS_URL = (process.env.REDIS_URL || '').trim();
const DEFAULT_TTL = Number(process.env.REDIS_CACHE_TTL || 60);

const memoryCache = new Map();
let client = null;
let ready = false;
let mode = REDIS_URL ? (REDIS_URL.startsWith('rediss://') ? 'cloud-redis-tls' : 'redis') : 'in-memory-fallback';
let lastError = null;
let stats = { hits: 0, misses: 0, writes: 0, invalidations: 0 };

if (REDIS_URL) {
  client = new Redis(REDIS_URL, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    tls: REDIS_URL.startsWith('rediss://') ? { rejectUnauthorized: false } : undefined,
    retryStrategy: (times) => Math.min(times * 500, 5000),
  });
  client.on('ready', () => {
    ready = true;
    lastError = null;
    console.log(`[redis] Connected (${mode})`);
  });
  client.on('error', (err) => {
    ready = false;
    lastError = err.message;
  });
  client.on('end', () => {
    ready = false;
  });
}

export async function cacheGet(key) {
  const fullKey = `crmk:${key}`;
  if (client && ready) {
    try {
      const raw = await client.get(fullKey);
      if (raw !== null) {
        stats.hits += 1;
        return JSON.parse(raw);
      }
      stats.misses += 1;
      return null;
    } catch (err) {
      lastError = err.message;
    }
  }
  const entry = memoryCache.get(fullKey);
  if (entry && entry.expiresAt > Date.now()) {
    stats.hits += 1;
    return entry.value;
  }
  if (entry) memoryCache.delete(fullKey);
  stats.misses += 1;
  return null;
}

export async function cacheSet(key, value, ttlSec = DEFAULT_TTL) {
  const fullKey = `crmk:${key}`;
  stats.writes += 1;
  if (client && ready) {
    try {
      await client.set(fullKey, JSON.stringify(value), 'EX', ttlSec);
      return;
    } catch (err) {
      lastError = err.message;
    }
  }
  memoryCache.set(fullKey, { value, expiresAt: Date.now() + ttlSec * 1000 });
}

export async function cacheInvalidate(prefixes = ['home', 'accounts', 'assets', 'list:']) {
  stats.invalidations += 1;
  if (client && ready) {
    try {
      for (const p of prefixes) {
        const keys = await client.keys(`crmk:${p}*`);
        if (keys.length) await client.del(...keys);
      }
      return;
    } catch (err) {
      lastError = err.message;
    }
  }
  for (const key of memoryCache.keys()) {
    if (prefixes.some((p) => key.startsWith(`crmk:${p}`))) memoryCache.delete(key);
  }
}

export async function cacheFlush() {
  stats.invalidations += 1;
  if (client && ready) {
    const keys = await client.keys('crmk:*');
    if (keys.length) await client.del(...keys);
    return keys.length;
  }
  const count = memoryCache.size;
  memoryCache.clear();
  return count;
}

export async function getCacheStatus() {
  let latencyMs = null;
  let keyCount = memoryCache.size;
  if (client && ready) {
    try {
      const start = Date.now();
      await client.ping();
      latencyMs = Date.now() - start;
      keyCount = (await client.keys('crmk:*')).length;
    } catch (err) {
      lastError = err.message;
    }
  }
  return {
    mode: client && ready ? mode : 'in-memory-fallback',
    configured: Boolean(REDIS_URL),
    connected: Boolean(client && ready),
    tls: REDIS_URL.startsWith('rediss://'),
    ttlSeconds: DEFAULT_TTL,
    latencyMs,
    keyCount,
    stats: { ...stats },
    error: lastError,
  };
}
