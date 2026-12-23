import { describe, expect, it } from 'vitest';
import { ProviderError } from '../providers/types';
import {
  createTestBucket,
  dedupeInFlight,
  withRateLimitAndBackoff,
} from './rate-limit';

describe('rate limiter and in-flight deduplication', () => {
  it('enforces spacing once token bucket capacity is exhausted', async () => {
    const bucket = createTestBucket({ capacity: 1, refillPerMs: 1 / 40 });
    const t0 = Date.now();
    await bucket.acquire();
    await bucket.acquire();
    const elapsed = Date.now() - t0;
    expect(elapsed).toBeGreaterThanOrEqual(30);
  });

  it('deduplicates concurrent in-flight calls for the same key', async () => {
    let calls = 0;
    const work = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return 'ok';
    };

    const [a, b, c] = await Promise.all([
      dedupeInFlight('quote:US:AAPL', work),
      dedupeInFlight('quote:US:AAPL', work),
      dedupeInFlight('quote:US:AAPL', work),
    ]);

    expect(a).toBe('ok');
    expect(b).toBe('ok');
    expect(c).toBe('ok');
    expect(calls).toBe(1);
  });

  it('retries RATE_LIMITED and UPSTREAM_ERROR with backoff and succeeds', async () => {
    let attempts = 0;
    const result = await withRateLimitAndBackoff(
      'mock',
      async () => {
        attempts += 1;
        if (attempts === 1) {
          throw new ProviderError('RATE_LIMITED', 'mock', 'Too many requests');
        }
        if (attempts === 2) {
          throw new ProviderError('UPSTREAM_ERROR', 'mock', '502 Bad Gateway');
        }
        return 'recovered';
      },
      { maxRetries: 2, baseDelayMs: 5 }
    );

    expect(result).toBe('recovered');
    expect(attempts).toBe(3);
  });

  it('does not retry non-retryable errors such as PARSE_ERROR', async () => {
    let attempts = 0;
    await expect(
      withRateLimitAndBackoff(
        'mock',
        async () => {
          attempts += 1;
          throw new ProviderError('PARSE_ERROR', 'mock', 'Invalid JSON');
        },
        { maxRetries: 2, baseDelayMs: 5 }
      )
    ).rejects.toThrow('Invalid JSON');

    expect(attempts).toBe(1);
  });
});
