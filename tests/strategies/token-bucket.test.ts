import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TokenBucketStrategy } from '../../src/strategies/token-bucket';
import { MemoryAdapter } from '../../src/adapters/memory';
import type { ResolvedOptions } from '../../src/types';
import type { Request, Response } from 'express';

function makeOptions(overrides: Partial<ResolvedOptions> = {}): ResolvedOptions {
  const adapter = new MemoryAdapter();
  return {
    strategy: 'token-bucket',
    adapter,
    max: 5,
    windowMs: 1000,
    keyBy: (req: Request) => req.ip ?? 'test',
    onLimitReached: (_req: Request, res: Response) => res.status(429).end(),
    headers: true,
    ...overrides,
  };
}

describe('TokenBucketStrategy', () => {
  let strategy: TokenBucketStrategy;
  let options: ResolvedOptions;
  let adapter: MemoryAdapter;

  beforeEach(() => {
    strategy = new TokenBucketStrategy();
    options = makeOptions();
    adapter = options.adapter as MemoryAdapter;
  });

  afterEach(() => {
    adapter.destroy();
  });

  it('allows a full burst up to max', async () => {
    for (let i = 0; i < 5; i++) {
      const result = await strategy.check('user1', options);
      expect(result.allowed).toBe(true);
    }
  });

  it('blocks once bucket is empty', async () => {
    for (let i = 0; i < 5; i++) {
      await strategy.check('user1', options);
    }
    const result = await strategy.check('user1', options);
    expect(result.allowed).toBe(false);
  });

  it('refills tokens over time', async () => {
    // Drain the bucket
    for (let i = 0; i < 5; i++) {
      await strategy.check('user1', options);
    }
    // Wait for partial refill (at 5 tokens/1000ms = 0.005 tokens/ms, 300ms ≈ 1.5 tokens)
    await new Promise((r) => setTimeout(r, 300));
    const result = await strategy.check('user1', options);
    expect(result.allowed).toBe(true);
  });

  it('tracks keys independently', async () => {
    for (let i = 0; i < 5; i++) {
      await strategy.check('user1', options);
    }
    const result = await strategy.check('user2', options);
    expect(result.allowed).toBe(true);
  });

  it('returns remaining as floor of tokens', async () => {
    await strategy.check('user1', options);
    const result = await strategy.check('user1', options);
    expect(result.remaining).toBe(3);
  });
});
