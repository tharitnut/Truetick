import { neon } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema';
import { getEnv } from '@/server/lib/env';

let cachedDb: NeonHttpDatabase<typeof schema> | null = null;

export function getDb(): NeonHttpDatabase<typeof schema> {
  if (cachedDb) {
    return cachedDb;
  }
  const env = getEnv();
  const sql = neon(env.DATABASE_URL);
  cachedDb = drizzle(sql, { schema });
  return cachedDb;
}

export { schema };
