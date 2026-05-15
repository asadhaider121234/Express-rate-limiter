import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express, { type Request, type Response } from 'express';
import { rateLimiter } from '../src/middleware';
import { MemoryAdapter } from '../src/adapters/memory';

type MockResponse = {
  statusCode: number;
  headers: Record<string, string | number>;
  body: unknown;
};

function createMockReq(ip = '127.0.0.1'): Partial<Request> {
  return { ip, headers: {} };
}

function createMockRes(): Response & { _data: MockResponse } {
  const data: MockResponse = { statusCode: 200, headers: {}, body: null };
  return {
    setHeader(name: string, value: string | number) {
      data.headers[name] = value;
      return this;
    },
    status(code: number) {
      data.statusCode = code;
      return this;
    },
    json(body: unknown) {
      data.body = body;
      return this;
    },
    _data: data,
  } as unknown as Response & { _data: MockResponse };
}

describe('rateLimiter middleware', () => {
  let adapter: MemoryAdapter;

  beforeEach(() => {
    adapter = new MemoryAdapter();
  });

  afterEach(() => {
    adapter.destroy();
  });

  it('calls next() for allowed requests', async () => {
    const middleware = rateLimiter({ max: 5, adapter });
    const req = createMockReq();
    const res = createMockRes();
    let nextCalled = false;

    await middleware(req as Request, res as Response, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(true);
  });

  it('blocks request and returns 429 when limit exceeded', async () => {
    const middleware = rateLimiter({ max: 2, adapter });

    for (let i = 0; i < 2; i++) {
      const req = createMockReq();
      const res = createMockRes();
      await middleware(req as Request, res as Response, () => {});
    }

    const req = createMockReq();
    const res = createMockRes();
    let nextCalled = false;
    await middleware(req as Request, res as Response, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(false);
    expect(res._data.statusCode).toBe(429);
  });

  it('sets X-RateLimit headers on allowed requests', async () => {
    const middleware = rateLimiter({ max: 10, adapter, headers: true });
    const req = createMockReq();
    const res = createMockRes();

    await middleware(req as Request, res as Response, () => {});

    expect(res._data.headers['X-RateLimit-Limit']).toBe(10);
    expect(res._data.headers['X-RateLimit-Remaining']).toBeDefined();
    expect(res._data.headers['X-RateLimit-Reset']).toBeDefined();
  });

  it('sets Retry-After header when blocked', async () => {
    const middleware = rateLimiter({ max: 1, adapter, headers: true });

    const req1 = createMockReq();
    const res1 = createMockRes();
    await middleware(req1 as Request, res1 as Response, () => {});

    const req2 = createMockReq();
    const res2 = createMockRes();
    await middleware(req2 as Request, res2 as Response, () => {});

    expect(res2._data.headers['Retry-After']).toBeDefined();
  });

  it('uses custom keyBy function', async () => {
    const middleware = rateLimiter({
      max: 2,
      adapter,
      keyBy: (req) => req.headers['x-api-key'] as string ?? 'anon',
    });

    // Two different API keys — should be tracked independently
    const req1 = { ip: '127.0.0.1', headers: { 'x-api-key': 'key-A' } } as unknown as Request;
    const req2 = { ip: '127.0.0.1', headers: { 'x-api-key': 'key-B' } } as unknown as Request;

    for (let i = 0; i < 2; i++) {
      await middleware(req1, createMockRes() as Response, () => {});
    }

    const res = createMockRes();
    let nextCalled = false;
    await middleware(req2, res as Response, () => {
      nextCalled = true;
    });

    expect(nextCalled).toBe(true);
  });

  it('calls custom onLimitReached handler', async () => {
    let customHandlerCalled = false;
    const middleware = rateLimiter({
      max: 1,
      adapter,
      onLimitReached: (_req, res) => {
        customHandlerCalled = true;
        res.status(429).json({ custom: true });
      },
    });

    await middleware(createMockReq() as Request, createMockRes() as Response, () => {});
    const res = createMockRes();
    await middleware(createMockReq() as Request, res as Response, () => {});

    expect(customHandlerCalled).toBe(true);
  });

  it('works with token-bucket strategy', async () => {
    const middleware = rateLimiter({ max: 3, adapter, strategy: 'token-bucket' });
    let allowed = 0;

    for (let i = 0; i < 5; i++) {
      const res = createMockRes();
      await middleware(createMockReq() as Request, res as Response, () => {
        allowed++;
      });
    }

    expect(allowed).toBe(3);
  });

  it('works with sliding-window strategy', async () => {
    const middleware = rateLimiter({
      max: 3,
      adapter,
      strategy: 'sliding-window',
      windowMs: 500,
    });
    let blocked = 0;

    for (let i = 0; i < 5; i++) {
      const res = createMockRes();
      await middleware(createMockReq() as Request, res as Response, () => {});
      if (res._data.statusCode === 429) blocked++;
    }

    expect(blocked).toBe(2);
  });
});
