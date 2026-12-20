import { describe, expect, it } from 'vitest';
import { createTestBucket, dedupeInFlight } from './rate-limit';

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
});
