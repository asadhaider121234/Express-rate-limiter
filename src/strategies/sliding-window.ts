import type { RateLimiterStrategy, RateLimitResult, ResolvedOptions } from '../types';

interface WindowState {
  /** Timestamps of all requests in the current window */
  timestamps: number[];
}

/**
 * Sliding Window Log strategy.
 *
 * Keeps a log of request timestamps for each client.
 * On every request, discards timestamps older than windowMs,
 * then counts what remains. No burst problem at window boundaries.
 *
 * Trade-off: higher memory usage than fixed window since timestamps
 * are stored per request (capped at `max` entries).
 *
 * Best for: stricter accuracy requirements, lower traffic APIs.
 */
export class SlidingWindowStrategy implements RateLimiterStrategy {
  async check(key: string, options: ResolvedOptions): Promise<RateLimitResult> {
    const { adapter, max, windowMs } = options;
    const storeKey = `sw:${key}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Load existing state
    const raw = await adapter.get(storeKey);
    const state: WindowState = raw
      ? (JSON.parse(raw) as WindowState)
      : { timestamps: [] };

    // Drop timestamps outside the current window
    state.timestamps = state.timestamps.filter((ts) => ts > windowStart);

    const count = state.timestamps.length;
    const allowed = count < max;

    if (allowed) {
      state.timestamps.push(now);
    }

    // Persist updated state; TTL = full window so cleanup is automatic
    await adapter.set(storeKey, JSON.stringify(state), windowMs);

    const remaining = Math.max(0, max - state.timestamps.length);
    // Reset when the oldest timestamp in the window expires
    const oldestTs = state.timestamps[0] ?? now;
    const resetInMs = Math.max(0, oldestTs + windowMs - now);

    return { allowed, limit: max, remaining, resetInMs };
  }
}
