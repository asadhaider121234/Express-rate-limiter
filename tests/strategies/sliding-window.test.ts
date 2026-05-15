import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SlidingWindowStrategy } from '../../src/strategies/sliding-window';
import { MemoryAdapter } from '../../src/adapters/memory';
import type { ResolvedOptions } from '../../src/types';
import type { Request, Response } from 'express';

function makeOptions(overrides: Partial<ResolvedOptions> = {}): ResolvedOptions {
  const adapter = new MemoryAdapter();
  return {
    strategy: 'sliding-window',
    adapter,
    max: 3,
    windowMs: 500,
    keyBy: (req: Request) => req.ip ?? 'test',
    onLimitReached: (_req: Request, res: Response) => res.status(429).end(),
    headers: true,
    ...overrides,
  };
}

describe('SlidingWindowStrategy', () => {
  let strategy: SlidingWindowStrategy;
  let options: ResolvedOptions;
  let adapter: MemoryAdapter;

  beforeEach(() => {
    strategy = new SlidingWindowStrategy();
    options = makeOptions();
    adapter = options.adapter as MemoryAdapter;
  });

  afterEach(() => {
    adapter.destroy();
  });

  it('allows requests within the limit', async () => {
    for (let i = 0; i < 3; i++) {
      const result = await strategy.check('user1', options);
      expect(result.allowed).toBe(true);
    }
  });

  it('blocks when limit is reached', async () => {
    for (let i = 0; i < 3; i++) {
      await strategy.check('user1', options);
    }
    const result = await strategy.check('user1', options);
    expect(result.allowed).toBe(false);
  });

  it('allows again after window slides past old requests', async () => {
    for (let i = 0; i < 3; i++) {
      await strategy.check('user1', options);
    }
    // Wait for the window to expire
    await new Promise((r) => setTimeout(r, 600));
    const result = await strategy.check('user1', options);
    expect(result.allowed).toBe(true);
  });

  it('tracks keys independently', async () => {
    for (let i = 0; i < 3; i++) {
      await strategy.check('user1', options);
    }
    const result = await strategy.check('user2', options);
    expect(result.allowed).toBe(true);
  });
});
