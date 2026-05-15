import type { RateLimiterStrategy, RateLimitResult, ResolvedOptions } from '../types';

/**
 * Fixed Window strategy.
 *
 * Divides time into fixed buckets (e.g. every 60s).
 * Counts requests per bucket per client key.
 * Simple and memory-efficient, but can allow 2× the limit
 * at window boundaries (burst at end of one window + start of next).
 *
 * Best for: basic API protection, non-critical rate limiting.
 */
export class FixedWindowStrategy implements RateLimiterStrategy {
  async check(key: string, options: ResolvedOptions): Promise<RateLimitResult> {
    const { adapter, max, windowMs } = options;

    // Build a bucket key tied to the current time window
    const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
    const bucketKey = `fw:${key}:${windowStart}`;

    const count = await adapter.increment(bucketKey, windowMs);
    const remaining = Math.max(0, max - count);
    const resetInMs = windowStart + windowMs - Date.now();

    return {
      allowed: count <= max,
      limit: max,
      remaining,
      resetInMs,
    };
  }
}
