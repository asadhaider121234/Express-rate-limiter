import type { StorageAdapter } from '../types';

/**
 * Minimal Redis client interface — compatible with ioredis and redis v4.
 * Using an interface keeps this adapter loosely coupled to any specific client.
 */
interface RedisClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string | number, ...args: unknown[]): Promise<unknown>;
  incr(key: string): Promise<number>;
  pexpire(key: string, ms: number): Promise<unknown>;
  del(key: string): Promise<unknown>;
  exists(key: string): Promise<number>;
}

export interface RedisAdapterOptions {
  /** A pre-created ioredis / redis client instance */
  client: RedisClient;
  /** Optional key prefix to namespace all rate limit keys */
  prefix?: string;
}

/**
 * Redis-backed storage adapter.
 * Use this for distributed / multi-server deployments.
 * Pass in an ioredis or redis v4 client instance.
 *
 * @example
 * import Redis from 'ioredis';
 * const adapter = new RedisAdapter({ client: new Redis(process.env.REDIS_URL) });
 */
export class RedisAdapter implements StorageAdapter {
  private client: RedisClient;
  private prefix: string;

  constructor({ client, prefix = 'rl:' }: RedisAdapterOptions) {
    this.client = client;
    this.prefix = prefix;
  }

  private k(key: string): string {
    return `${this.prefix}${key}`;
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(this.k(key));
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    // PX sets TTL in milliseconds
    await this.client.set(this.k(key), value, 'PX', ttlMs);
  }

  async increment(key: string, ttlMs: number): Promise<number> {
    const k = this.k(key);
    const count = await this.client.incr(k);
    // Only set TTL on first increment to preserve the existing window
    if (count === 1) {
      await this.client.pexpire(k, ttlMs);
    }
    return count;
  }

  async delete(key: string): Promise<void> {
    await this.client.del(this.k(key));
  }
}
