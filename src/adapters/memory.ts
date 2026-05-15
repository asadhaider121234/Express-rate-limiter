import type { StorageAdapter } from '../types';

interface Entry {
  value: string;
  expiresAt: number;
}

/**
 * In-memory storage adapter backed by a Map.
 * Best for single-server deployments or development.
 * Automatically cleans up expired keys every 60 seconds.
 */
export class MemoryAdapter implements StorageAdapter {
  private store = new Map<string, Entry>();
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor(cleanupIntervalMs = 60_000) {
    this.cleanupInterval = setInterval(() => this.cleanup(), cleanupIntervalMs);
    // Don't block process exit
    if (this.cleanupInterval.unref) this.cleanupInterval.unref();
  }

  async get(key: string): Promise<string | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlMs: number): Promise<void> {
    this.store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async increment(key: string, ttlMs: number): Promise<number> {
    const entry = this.store.get(key);
    const now = Date.now();

    if (!entry || now > entry.expiresAt) {
      this.store.set(key, { value: '1', expiresAt: now + ttlMs });
      return 1;
    }

    const next = parseInt(entry.value, 10) + 1;
    this.store.set(key, { value: String(next), expiresAt: entry.expiresAt });
    return next;
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  /** Remove all expired entries to prevent unbounded memory growth. */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.store) {
      if (now > entry.expiresAt) this.store.delete(key);
    }
  }

  /** Call this in tests or on server shutdown to stop the cleanup timer. */
  destroy(): void {
    clearInterval(this.cleanupInterval);
    this.store.clear();
  }

  /** Expose store size for testing */
  get size(): number {
    return this.store.size;
  }
}
