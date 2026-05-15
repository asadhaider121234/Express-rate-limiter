import type { RateLimiterStrategy, RateLimitResult, ResolvedOptions } from '../types';

interface BucketState {
  tokens: number;
  lastRefill: number;
}

/**
 * Token Bucket strategy.
 *
 * Each client has a "bucket" that holds up to `max` tokens.
 * Tokens refill continuously at a rate of (max / windowMs) per ms.
 * Each request consumes one token. If the bucket is empty, the request
 * is rejected until tokens refill.
 *
 * Advantages:
 * - Allows short bursts (full bucket at start)
 * - Smooths out traffic over time
 * - No hard boundary problem like fixed window
 *
 * Best for: production APIs, payment endpoints, any flow requiring
 * smooth request handling with burst tolerance.
 */
export class TokenBucketStrategy implements RateLimiterStrategy {
  async check(key: string, options: ResolvedOptions): Promise<RateLimitResult> {
    const { adapter, max, windowMs } = options;
    const storeKey = `tb:${key}`;
    const now = Date.now();

    // Tokens added per millisecond
    const refillRate = max / windowMs;

    // Load existing bucket state
    const raw = await adapter.get(storeKey);
    const state: BucketState = raw
      ? (JSON.parse(raw) as BucketState)
      : { tokens: max, lastRefill: now };

    // Refill tokens based on elapsed time
    const elapsed = now - state.lastRefill;
    const refilled = elapsed * refillRate;
    state.tokens = Math.min(max, state.tokens + refilled);
    state.lastRefill = now;

    const allowed = state.tokens >= 1;

    if (allowed) {
      state.tokens -= 1;
    }

    // Persist with TTL = time to fully refill an empty bucket
    const ttl = Math.ceil(max / refillRate);
    await adapter.set(storeKey, JSON.stringify(state), ttl);

    const remaining = Math.floor(state.tokens);
    // Time until at least 1 token is available
    const resetInMs = allowed ? 0 : Math.ceil((1 - state.tokens) / refillRate);

    return { allowed, limit: max, remaining, resetInMs };
  }
}
