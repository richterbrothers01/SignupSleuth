/**
 * In-memory sliding-window rate limiter (best-effort abuse dampening).
 *
 * HONEST LIMITS — read before trusting this as a hard cap:
 * State lives in this process/isolate only. On Cloudflare Workers each
 * isolate has its own copy of the map, isolates are spun up and torn
 * down freely, and requests for the same client can land on different
 * isolates — so the effective limit is (configured limit × number of
 * warm isolates), and counters reset whenever an isolate recycles.
 * The same applies, to a lesser degree, across Vercel function
 * instances. This stops naive single-source floods and runaway snippet
 * loops; it is NOT a global quota. A hard limit needs a shared store
 * (Cloudflare Rate Limiting rules / a Durable Object, or an external
 * Redis) in front of these routes.
 *
 * Keys are namespaced strings chosen by the caller, e.g.
 * "signups:ip:1.2.3.4" or "signups:code:brave-123456".
 */


const buckets = new Map<string, number[]>();

/** Bound memory: when the map grows past this, oldest keys are evicted. */
const MAX_KEYS = 10_000;

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the oldest hit in the window expires (0 if allowed). */
  retryAfterSeconds: number;
}

/**
 * Record one hit for `key` and report whether it is within `limit`
 * hits per `windowMs`. Blocked hits are NOT recorded, so a client that
 * keeps hammering does not extend its own lockout window.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  let hits = buckets.get(key);
  if (hits) {
    // Drop expired hits. Timestamps are appended in order, so a scan
    // from the front is enough.
    let first = 0;
    while (first < hits.length && hits[first] <= cutoff) first++;
    if (first > 0) hits = hits.slice(first);
  } else {
    hits = [];
    if (buckets.size >= MAX_KEYS) {
      // Evict oldest-inserted keys (Map preserves insertion order).
      for (const oldest of buckets.keys()) {
        buckets.delete(oldest);
        if (buckets.size < MAX_KEYS) break;
      }
    }
  }
  if (hits.length >= limit) {
    buckets.set(key, hits);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((hits[0] + windowMs - now) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }
  hits.push(now);
  buckets.set(key, hits);
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Client IP for rate-limit keys.
 *
 * cf-connecting-ip first: Cloudflare sets it and strips any client-sent
 * copy, so it cannot be spoofed through the Workers deployment.
 * x-forwarded-for is only consulted when cf-connecting-ip is absent
 * (the Vercel deployment, where Vercel sets/appends it), and only its
 * FIRST entry is used. Note x-forwarded-for is spoofable wherever no
 * trusted proxy overwrites it, which is one more reason this limiter is
 * dampening, not a hard cap. Falls back to "unknown" (one shared
 * bucket) rather than failing open per-request.
 */
export function clientIp(request: { headers: Headers }): string {
  const cf = request.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf.slice(0, 64);
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return "unknown";
}

/** Generic 429 with a Retry-After header. No detail about which limit hit. */
export function rateLimitResponse(retryAfterSeconds: number): Response {
  return Response.json(
    { error: "Too many requests. Please try again shortly." },
    {
      status: 429,
      headers: { "Retry-After": String(Math.max(1, retryAfterSeconds)) },
    }
  );
}

/* ------------------------------------------------------------------ */
/* One-shot throttle (click dedupe)                                    */
/* ------------------------------------------------------------------ */

const lastSeen = new Map<string, number>();

/**
 * True at most once per `windowMs` for a given key; false for repeats
 * inside the window. Used to skip duplicate click records from the
 * same IP + code (refresh spam, double-taps, prefetchers) without
 * slowing the redirect. Same per-isolate limits as the limiter above.
 */
export function throttleOnce(key: string, windowMs: number): boolean {
  const now = Date.now();
  const previous = lastSeen.get(key);
  if (previous !== undefined && now - previous < windowMs) return false;
  if (lastSeen.size >= MAX_KEYS && previous === undefined) {
    for (const [k, ts] of lastSeen) {
      if (now - ts >= windowMs) lastSeen.delete(k);
    }
    if (lastSeen.size >= MAX_KEYS) {
      for (const oldest of lastSeen.keys()) {
        lastSeen.delete(oldest);
        if (lastSeen.size < MAX_KEYS) break;
      }
    }
  }
  lastSeen.set(key, now);
  return true;
}
