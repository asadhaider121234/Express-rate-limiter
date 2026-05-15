import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryAdapter } from '../../src/adapters/memory';

describe('MemoryAdapter', () => {
  let adapter: MemoryAdapter;

  beforeEach(() => {
    adapter = new MemoryAdapter();
  });

  afterEach(() => {
    adapter.destroy();
  });

  it('returns null for a missing key', async () => {
    expect(await adapter.get('missing')).toBeNull();
  });

  it('stores and retrieves a value', async () => {
    await adapter.set('key', 'hello', 5000);
    expect(await adapter.get('key')).toBe('hello');
  });

  it('returns null for an expired key', async () => {
    await adapter.set('key', 'value', 1); // 1ms TTL
    await new Promise((r) => setTimeout(r, 10));
    expect(await adapter.get('key')).toBeNull();
  });

  it('increments a new key starting at 1', async () => {
    expect(await adapter.increment('counter', 5000)).toBe(1);
  });

  it('increments sequentially', async () => {
    await adapter.increment('counter', 5000);
    await adapter.increment('counter', 5000);
    expect(await adapter.increment('counter', 5000)).toBe(3);
  });

  it('resets counter after TTL expires', async () => {
    await adapter.increment('counter', 10);
    await new Promise((r) => setTimeout(r, 20));
    expect(await adapter.increment('counter', 5000)).toBe(1);
  });

  it('deletes a key', async () => {
    await adapter.set('key', 'value', 5000);
    await adapter.delete('key');
    expect(await adapter.get('key')).toBeNull();
  });
});
