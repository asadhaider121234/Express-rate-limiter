import type { Request, Response, NextFunction } from 'express';

/**
 * The result returned by a strategy after checking a request.
 */
export interface RateLimitResult {
  /** Whether the request is allowed through */
  allowed: boolean;
  /** Total requests allowed in the window */
  limit: number;
  /** Remaining requests in current window */
  remaining: number;
  /** Milliseconds until the window resets */
  resetInMs: number;
}

/**
 * Interface every rate-limiting strategy must implement.
 * Strategies are decoupled from storage — they delegate
 * reads/writes to a StorageAdapter.
 */
export interface RateLimiterStrategy {
  check(key: string, options: ResolvedOptions): Promise<RateLimitResult>;
}

/**
 * Interface every storage adapter must implement.
 * Swap between MemoryAdapter and RedisAdapter without
 * changing any strategy code.
 */
export interface StorageAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlMs: number): Promise<void>;
  increment(key: string, ttlMs: number): Promise<number>;
  delete(key: string): Promise<void>;
}

/**
 * Available rate-limiting algorithm names.
 */
export type StrategyName = 'fixed-window' | 'sliding-window' | 'token-bucket';

/**
 * Options passed by the consumer when creating the middleware.
 */
export interface RateLimiterOptions {
  /** Algorithm to use (default: 'fixed-window') */
  strategy?: StrategyName;
  /** Storage backend (default: MemoryAdapter) */
  adapter?: StorageAdapter;
  /** Maximum requests allowed per window */
  max: number;
  /** Time window in milliseconds (default: 60000) */
  windowMs?: number;
  /** Extract a unique key per client from the request */
  keyBy?: (req: Request) => string;
  /** Called when a client exceeds the limit */
  onLimitReached?: (req: Request, res: Response) => void;
  /** If true, rate limit headers are added to every response */
  headers?: boolean;
}

/**
 * Fully resolved options with all defaults applied.
 * Used internally by strategies and middleware.
 */
export interface ResolvedOptions {
  strategy: StrategyName;
  adapter: StorageAdapter;
  max: number;
  windowMs: number;
  keyBy: (req: Request) => string;
  onLimitReached: (req: Request, res: Response) => void;
  headers: boolean;
}
