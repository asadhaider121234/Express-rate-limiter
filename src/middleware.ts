import type { Request, Response, NextFunction } from 'express';
import type { RateLimiterOptions, ResolvedOptions } from './types';
import { MemoryAdapter } from './adapters/memory';
import { FixedWindowStrategy } from './strategies/fixed-window';
import { SlidingWindowStrategy } from './strategies/sliding-window';
import { TokenBucketStrategy } from './strategies/token-bucket';

/**
 * Factory function that creates an Express rate-limiter middleware.
 *
 * @example
 * app.use(rateLimiter({ max: 100, windowMs: 60_000 }));
 *
 * @example — with Redis and token-bucket
 * import Redis from 'ioredis';
 * import { RedisAdapter } from 'express-rate-limiter/adapters/redis';
 *
 * app.use(rateLimiter({
 *   strategy: 'token-bucket',
 *   adapter: new RedisAdapter({ client: new Redis(process.env.REDIS_URL) }),
 *   max: 200,
 *   windowMs: 60_000,
 *   keyBy: (req) => req.headers['x-api-key'] as string ?? req.ip ?? 'unknown',
 * }));
 */
export function rateLimiter(options: RateLimiterOptions) {
  // Apply defaults
  const resolved: ResolvedOptions = {
    strategy: options.strategy ?? 'fixed-window',
    adapter: options.adapter ?? new MemoryAdapter(),
    max: options.max,
    windowMs: options.windowMs ?? 60_000,
    keyBy: options.keyBy ?? ((req) => req.ip ?? 'unknown'),
    onLimitReached:
      options.onLimitReached ??
      ((_, res) => {
        res.status(429).json({
          error: 'Too Many Requests',
          message: 'You have exceeded the rate limit. Please try again later.',
        });
      }),
    headers: options.headers ?? true,
  };

  // Select strategy
  const strategyMap = {
    'fixed-window': new FixedWindowStrategy(),
    'sliding-window': new SlidingWindowStrategy(),
    'token-bucket': new TokenBucketStrategy(),
  };

  const strategy = strategyMap[resolved.strategy];

  return async function rateLimiterMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const key = resolved.keyBy(req);

    const result = await strategy.check(key, resolved);

    // Attach standard rate limit headers
    if (resolved.headers) {
      res.setHeader('X-RateLimit-Limit', result.limit);
      res.setHeader('X-RateLimit-Remaining', result.remaining);
      res.setHeader(
        'X-RateLimit-Reset',
        Math.ceil((Date.now() + result.resetInMs) / 1000) // Unix timestamp
      );
      if (!result.allowed) {
        res.setHeader('Retry-After', Math.ceil(result.resetInMs / 1000));
      }
    }

    if (!result.allowed) {
      resolved.onLimitReached(req, res);
      return;
    }

    next();
  };
}
