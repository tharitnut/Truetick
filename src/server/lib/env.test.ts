import { describe, expect, it } from 'vitest';
import { getEnv, isMockProvidersEnabled } from './env';

describe('env validation', () => {
  it('throws when DATABASE_URL is missing', () => {
    expect(() => getEnv({ NODE_ENV: 'test' })).toThrow(/DATABASE_URL/);
  });

  it('parses valid environment and defaults USE_MOCK_PROVIDERS to true', () => {
    const parsed = getEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://user:pass@localhost/db',
    });
    expect(parsed.DATABASE_URL).toBe('postgresql://user:pass@localhost/db');
    expect(parsed.USE_MOCK_PROVIDERS).toBe(true);
  });

  it('parses USE_MOCK_PROVIDERS=false strictly', () => {
    const parsed = getEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost/db',
      USE_MOCK_PROVIDERS: 'false',
    });
    expect(parsed.USE_MOCK_PROVIDERS).toBe(false);
    expect(isMockProvidersEnabled({ USE_MOCK_PROVIDERS: 'false' })).toBe(false);
  });
});
