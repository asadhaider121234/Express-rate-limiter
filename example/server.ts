import express from 'express';
import { rateLimiter } from '../src/index';
import { MemoryAdapter } from '../src/adapters/memory';

const app = express();
app.use(express.json());

const adapter = new MemoryAdapter();

// Global rate limiter: 100 requests per minute per IP
app.use(
  rateLimiter({
    strategy: 'fixed-window',
    adapter,
    max: 100,
    windowMs: 60_000,
  })
);

// Stricter limiter on auth endpoints: 10 per minute per IP
const authLimiter = rateLimiter({
  strategy: 'sliding-window',
  adapter,
  max: 10,
  windowMs: 60_000,
  keyBy: (req) => `auth:${req.ip}`,
  onLimitReached: (_req, res) => {
    res.status(429).json({
      error: 'Too many login attempts',
      message: 'Please wait before trying again.',
    });
  },
});

// Token-bucket on API endpoints: bursts allowed, smoothed over time
const apiLimiter = rateLimiter({
  strategy: 'token-bucket',
  adapter,
  max: 30,
  windowMs: 60_000,
  keyBy: (req) => (req.headers['x-api-key'] as string) ?? req.ip ?? 'unknown',
});

app.post('/auth/login', authLimiter, (_req, res) => {
  res.json({ message: 'Login successful' });
});

app.get('/api/data', apiLimiter, (_req, res) => {
  res.json({ data: [1, 2, 3], timestamp: new Date().toISOString() });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log('Try: curl http://localhost:3000/api/data');
});
