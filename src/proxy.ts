import { NextResponse, type NextRequest } from 'next/server';
import { isTestAuthEnabled, TEST_AUTH_COOKIE } from '@/server/auth/session';

export function proxy(request: NextRequest) {
  const hasBetterAuthCookie =
    request.cookies.has('better-auth.session_token') ||
    request.cookies.has('__Secure-better-auth.session_token');
  const hasTestCookie = isTestAuthEnabled() && request.cookies.has(TEST_AUTH_COOKIE);

  if (!hasBetterAuthCookie && !hasTestCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/watchlist/:path*', '/news/:path*', '/stocks/:path*'],
};
