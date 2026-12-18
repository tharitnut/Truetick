import { cookies, headers } from 'next/headers';
import { getAuth } from './index';

export interface AppSession {
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
}

export const TEST_AUTH_COOKIE = 'truetick_test_session';

export function isTestAuthEnabled(): boolean {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.ENABLE_TEST_AUTH === 'true' &&
    process.env.USE_MOCK_PROVIDERS === 'true'
  );
}

/**
 * Retrieve the authenticated user session on the server.
 * Never trusts client-supplied user IDs.
 */
export async function getServerSession(): Promise<AppSession | null> {
  if (isTestAuthEnabled()) {
    const cookieStore = await cookies();
    const raw = cookieStore.get(TEST_AUTH_COOKIE)?.value;
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { id?: string; name?: string; email?: string };
        if (parsed.id && parsed.email) {
          return {
            user: {
              id: parsed.id,
              name: parsed.name ?? 'Test User',
              email: parsed.email,
              image: null,
            },
          };
        }
      } catch {
        // Ignore invalid test cookie
      }
    }
  }

  const session = await getAuth().api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    return null;
  }

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
    },
  };
}
