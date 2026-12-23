import { ProviderError } from '@/server/providers/types';

export interface TokenBucketConfig {
  capacity: number;
  refillPerMs: number;
}

class TokenBucket {
  private tokens: number;
  private lastRefillMs: number;
  private readonly capacity: number;
  private readonly refillPerMs: number;
  private queue: Promise<void> = Promise.resolve();

  constructor(config: TokenBucketConfig) {
    this.capacity = config.capacity;
    this.tokens = config.capacity;
    this.refillPerMs = config.refillPerMs;
    this.lastRefillMs = Date.now();
  }

  private refill(now: number) {
    const elapsed = Math.max(0, now - this.lastRefillMs);
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerMs);
    this.lastRefillMs = now;
  }

  async acquire(): Promise<void> {
    const prev = this.queue;
    let release!: () => void;
    this.queue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    try {
      while (true) {
        const now = Date.now();
        this.refill(now);
        if (this.tokens >= 1) {
          this.tokens -= 1;
          return;
        }
        const waitMs = Math.ceil((1 - this.tokens) / this.refillPerMs);
        await sleep(Math.max(10, waitMs));
      }
    } finally {
      release();
    }
  }
}

const BUCKET_CONFIGS: Record<string, TokenBucketConfig> = {
  // Finnhub free tier: 60 calls/min -> cap at 55/min with burst 10
  finnhub: { capacity: 10, refillPerMs: 55 / 60_000 },
  // Twelve Data free tier: 8 credits/min -> cap at 7/min with burst 4
  twelvedata: { capacity: 4, refillPerMs: 7 / 60_000 },
  // SEC EDGAR: max 10 req/sec -> cap at 5/sec
  sec: { capacity: 5, refillPerMs: 5 / 1_000 },
  mock: { capacity: 1000, refillPerMs: 1000 },
};

// shortcut: per-process in-memory maps; on serverless, DB quote/candle caching absorbs repeat requests across instances
const buckets = new Map<string, TokenBucket>();
const inFlight = new Map<string, Promise<unknown>>();

export function getRateLimiter(provider: string): TokenBucket {
  let bucket = buckets.get(provider);
  if (!bucket) {
    const cfg = BUCKET_CONFIGS[provider] ?? { capacity: 5, refillPerMs: 5 / 60_000 };
    bucket = new TokenBucket(cfg);
    buckets.set(provider, bucket);
  }
  return bucket;
}

/**
 * Deduplicate concurrent in-flight requests for the same key (e.g. "quote:US:AAPL").
 */
export function dedupeInFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = fn().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export async function withRateLimitAndBackoff<T>(
  provider: string,
  fn: () => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 400;
  const limiter = getRateLimiter(provider);

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    await limiter.acquire();
    try {
      return await fn();
    } catch (err) {
      const retryable =
        err instanceof ProviderError &&
        (err.kind === 'RATE_LIMITED' || err.kind === 'UPSTREAM_ERROR');

      if (!retryable || attempt === maxRetries) {
        throw err;
      }

      const exp = baseDelayMs * 2 ** attempt;
      const jitter = Math.floor(Math.random() * 150);
      await sleep(exp + jitter);
    }
  }

  throw new Error('Unreachable backoff exit');
}

export function createTestBucket(config: TokenBucketConfig): TokenBucket {
  return new TokenBucket(config);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
