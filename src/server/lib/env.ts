import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_URL_TEST: z.string().optional(),

  AUTH_SECRET: z.string().optional(),
  AUTH_GITHUB_ID: z.string().optional(),
  AUTH_GITHUB_SECRET: z.string().optional(),
  CRON_SECRET: z.string().optional(),

  US_QUOTE_API_KEY: z.string().optional(),
  US_NEWS_API_KEY: z.string().optional(),
  SEC_USER_AGENT: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),

  USE_MOCK_PROVIDERS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

/**
 * Parse and validate server environment variables once, failing fast on invalid config.
 */
export function getEnv(source: Record<string, string | undefined> = process.env): Env {
  if (source === process.env && cachedEnv) {
    return cachedEnv;
  }

  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  if (source === process.env) {
    cachedEnv = parsed.data;
  }
  return parsed.data;
}

/**
 * Check whether mock providers are enabled without requiring DATABASE_URL at build/render time.
 */
export function isMockProvidersEnabled(
  source: Record<string, string | undefined> = process.env
): boolean {
  return source.USE_MOCK_PROVIDERS !== 'false';
}
