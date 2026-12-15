/**
 * Oddiy xotiradagi rate-limit (serverless instance doirasida).
 * Eslatma: har bir serverless instance alohida hisoblaydi — qat'iy global
 * limit uchun kelajakda Redis/Upstash kerak. Bu qatlam flood/suiiste'molni
 * sezilarli kamaytiradi.
 */

export class RateLimitError extends Error {
  constructor(retryAfterSec) {
    super(
      `Juda ko'p so'rov yuborildi. ${retryAfterSec} soniyadan keyin qayta urining.`
    );
    this.name = "RateLimitError";
    this.status = 429;
    this.retryAfterSec = retryAfterSec;
  }
}

export function createRateLimiter() {
  const hits = new Map();
  return function check({ key, limit, windowMs, now = Date.now() }) {
    if (hits.size > 10000) {
      for (const [k, v] of hits) {
        if (now >= v.resetAt) hits.delete(k);
      }
    }
    let entry = hits.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > limit) {
      return {
        ok: false,
        remaining: 0,
        retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
      };
    }
    return { ok: true, remaining: limit - entry.count, retryAfterSec: 0 };
  };
}

export const checkRateLimit = createRateLimiter();

export function enforceRateLimit(key, limit, windowMs = 60000) {
  const result = checkRateLimit({ key, limit, windowMs });
  if (!result.ok) throw new RateLimitError(result.retryAfterSec);
  return result;
}

export function clientIp(request) {
  const headers = request?.headers;
  const get = (name) => {
    try {
      return headers?.get ? headers.get(name) : headers?.[name];
    } catch {
      return null;
    }
  };
  const cf = get("cf-connecting-ip");
  if (cf) return String(cf).trim();
  const xff = get("x-forwarded-for");
  if (xff) return String(xff).split(",")[0].trim();
  return get("x-real-ip") || "unknown";
}
