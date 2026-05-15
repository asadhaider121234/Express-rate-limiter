import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FixedWindowStrategy } from '../../src/strategies/fixed-window';
import { MemoryAdapter } from '../../src/adapters/memory';
import type { ResolvedOptions } from '../../src/types';
import type { Request, Response } from 'express';

function makeOptions(overrides: Partial<ResolvedOptions> = {}): ResolvedOptions {
  const adapter = new MemoryAdapter();
  return {
    strategy: 'fixed-window',
    adapter,
    max: 5,
    windowMs: 60_000,
    keyBy: (req: Request) => req.ip ?? 'test',
    onLimitReached: (_req: Request, res: Response) => res.status(429).end(),
    headers: true,
    ...overrides,
  };
}

describe('FixedWindowStrategy', () => {
  let strategy: FixedWindowStrategy;
  let options: ResolvedOptions;
  let adapter: MemoryAdapter;

  beforeEach(() => {
    strategy = new FixedWindowStrategy();
    options = makeOptions();
    adapter = options.adapter as MemoryAdapter;
  });

  afterEach(() => {
    adapter.destroy();
  });

  it('allows requests within the limit', async () => {
    for (let i = 0; i < 5; i++) {
      const result = await strategy.check('user1', options);
      expect(result.allowed).toBe(true);
    }
  });

  it('blocks the request that exceeds the limit', async () => {
    for (let i = 0; i < 5; i++) {
      await strategy.check('user1', options);
    }
    const result = await strategy.check('user1', options);
    expect(result.allowed).toBe(false);
  });

  it('returns correct remaining count', async () => {
    await strategy.check('user1', options);
    await strategy.check('user1', options);
    const result = await strategy.check('user1', options);
    expect(result.remaining).toBe(2);
  });

  it('tracks different keys independently', async () => {
    for (let i = 0; i < 5; i++) {
      await strategy.check('user1', options);
    }
    const result = await strategy.check('user2', options);
    expect(result.allowed).toBe(true);
  });

  it('returns limit in result', async () => {
    const result = await strategy.check('user1', options);
    expect(result.limit).toBe(5);
  });

  it('returns a positive resetInMs', async () => {
    const result = await strategy.check('user1', options);
    expect(result.resetInMs).toBeGreaterThan(0);
    expect(result.resetInMs).toBeLessThanOrEqual(60_000);
  });
});
