export { rateLimiter } from './middleware';
export { MemoryAdapter } from './adapters/memory';
export { RedisAdapter } from './adapters/redis';
export { FixedWindowStrategy } from './strategies/fixed-window';
export { SlidingWindowStrategy } from './strategies/sliding-window';
export { TokenBucketStrategy } from './strategies/token-bucket';

export type {
  RateLimiterOptions,
  RateLimiterStrategy,
  StorageAdapter,
  RateLimitResult,
  ResolvedOptions,
  StrategyName,
} from './types';
