# express-rate-limiter

A flexible, production-ready rate-limiting middleware for Express.js — written in TypeScript with full type exports, three battle-tested algorithms, and swappable storage adapters.

## Features

- **3 algorithms** — Fixed Window, Sliding Window, Token Bucket
- **2 storage adapters** — In-memory (single server) and Redis (distributed)
- **Fully typed** — complete TypeScript types and JSDoc on every export
- **Dual ESM + CJS build** — works in any Node.js environment
- **Extensible** — plug in your own strategy or adapter via clean interfaces
- **Standard headers** — `X-RateLimit-*` and `Retry-After` out of the box

## Installation

```bash
npm install express-rate-limiter
```

For Redis support:
```bash
npm install express-rate-limiter ioredis
```

## Quick Start

```typescript
import express from 'express';
import { rateLimiter } from 'express-rate-limiter';

const app = express();

// 100 requests per minute per IP (default: fixed-window + in-memory)
app.use(rateLimiter({ max: 100, windowMs: 60_000 }));

app.get('/', (req, res) => res.json({ message: 'Hello!' }));
app.listen(3000);
```

## Algorithms

### Fixed Window (default)

Counts requests in fixed time buckets. Simple and memory-efficient.

```typescript
app.use(rateLimiter({
  strategy: 'fixed-window',
  max: 100,
  windowMs: 60_000,
}));
```

**Best for:** basic API protection, non-critical endpoints.
**Trade-off:** clients can burst up to 2× the limit at window boundaries.

### Sliding Window

Tracks a rolling window of timestamps. No burst problem at boundaries.

```typescript
app.use(rateLimiter({
  strategy: 'sliding-window',
  max: 100,
  windowMs: 60_000,
}));
```

**Best for:** stricter accuracy requirements.
**Trade-off:** higher memory usage (stores timestamps per request).

### Token Bucket

A bucket refills continuously at `max / windowMs` tokens per ms.
Requests consume one token. Allows bursts while smoothing sustained traffic.

```typescript
app.use(rateLimiter({
  strategy: 'token-bucket',
  max: 100,
  windowMs: 60_000,
}));
```

**Best for:** production APIs, payment endpoints, any flow needing burst tolerance.

## Storage Adapters

### MemoryAdapter (default)

Zero configuration. Stores state in process memory. Suitable for single-server deployments.

```typescript
import { rateLimiter } from 'express-rate-limiter';

app.use(rateLimiter({ max: 100 })); // MemoryAdapter used automatically
```

### RedisAdapter

Distributed state across multiple servers. Pass in any `ioredis` client.

```typescript
import Redis from 'ioredis';
import { rateLimiter } from 'express-rate-limiter';
import { RedisAdapter } from 'express-rate-limiter/adapters/redis';

const redis = new Redis(process.env.REDIS_URL);

app.use(rateLimiter({
  strategy: 'token-bucket',
  adapter: new RedisAdapter({ client: redis, prefix: 'myapp:rl:' }),
  max: 200,
  windowMs: 60_000,
}));
```

## Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `max` | `number` | required | Max requests per window |
| `windowMs` | `number` | `60000` | Time window in milliseconds |
| `strategy` | `StrategyName` | `'fixed-window'` | Algorithm to use |
| `adapter` | `StorageAdapter` | `MemoryAdapter` | Storage backend |
| `keyBy` | `(req) => string` | `req.ip` | Extract client identifier |
| `onLimitReached` | `(req, res) => void` | 429 JSON response | Handler when limit exceeded |
| `headers` | `boolean` | `true` | Set `X-RateLimit-*` headers |

## Advanced Usage

### Rate limiting by API key

```typescript
app.use('/api', rateLimiter({
  strategy: 'token-bucket',
  max: 1000,
  windowMs: 60_000,
  keyBy: (req) => req.headers['x-api-key'] as string ?? req.ip ?? 'anon',
  onLimitReached: (_req, res) => {
    res.status(429).json({
      error: 'Rate limit exceeded',
      retryAfter: res.getHeader('Retry-After'),
    });
  },
}));
```

### Different limits per route

```typescript
const globalLimiter = rateLimiter({ max: 200, windowMs: 60_000 });
const authLimiter   = rateLimiter({ strategy: 'sliding-window', max: 10,  windowMs: 60_000 });
const apiLimiter    = rateLimiter({ strategy: 'token-bucket',   max: 100, windowMs: 60_000 });

app.use(globalLimiter);
app.post('/auth/login', authLimiter, loginHandler);
app.use('/api', apiLimiter);
```

### Custom storage adapter

Implement the `StorageAdapter` interface to use any backend:

```typescript
import type { StorageAdapter } from 'express-rate-limiter';

class MyCustomAdapter implements StorageAdapter {
  async get(key: string) { /* ... */ }
  async set(key: string, value: string, ttlMs: number) { /* ... */ }
  async increment(key: string, ttlMs: number) { /* ... */ }
  async delete(key: string) { /* ... */ }
}
```

## Response Headers

When `headers: true` (default), every response includes:

```
X-RateLimit-Limit:     100
X-RateLimit-Remaining: 87
X-RateLimit-Reset:     1716900120   (Unix timestamp)
Retry-After:           42           (seconds, only on 429 responses)
```

## Development

```bash
git clone https://github.com/yourusername/express-rate-limiter
cd express-rate-limiter
npm install

npm test           # run all 30 tests
npm run build      # compile ESM + CJS + .d.ts
npm run test:watch # watch mode
```

## License

MIT
