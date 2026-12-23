import type { Metadata } from 'next';
import Link from 'next/link';
import { Geist, Geist_Mono } from 'next/font/google';
import { Suspense } from 'react';
import { NavLinks } from '@/components/ui/nav-links';
import { QueryProvider } from '@/components/ui/query-provider';
import { en } from '@/lib/i18n/en';
import { isMockProvidersEnabled } from '@/server/lib/env';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: en.appName,
  description: en.tagline,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const showSampleBanner = isMockProvidersEnabled();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#090b0f] text-slate-100 selection:bg-emerald-500/25 selection:text-emerald-100">
        {showSampleBanner && (
          <div
            role="status"
            className="w-full bg-amber-400 px-4 py-1.5 text-center text-xs font-medium text-slate-950"
          >
            {en.banners.sampleData}
          </div>
        )}

        <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090b0f]/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-lg text-base font-semibold tracking-tight text-slate-100 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-400"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4 text-emerald-400"
              >
                <path d="M3 17l6-6 4 4 8-8" />
                <path d="M17 7h4v4" />
              </svg>
              <span>{en.appName}</span>
            </Link>

            <Suspense
              fallback={
                <nav aria-label="Primary" className="flex items-center gap-1 text-sm">
                  <Link
                    href="/watchlist"
                    className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-1.5 font-medium text-slate-400 sm:min-h-0"
                  >
                    {en.nav.watchlist}
                  </Link>
                  <Link
                    href="/news"
                    className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-1.5 font-medium text-slate-400 sm:min-h-0"
                  >
                    News
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex min-h-[40px] items-center rounded-lg px-3 py-1.5 font-medium text-slate-400 sm:min-h-0"
                  >
                    {en.nav.dashboard}
                  </Link>
                </nav>
              }
            >
              <NavLinks />
            </Suspense>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
          <QueryProvider>{children}</QueryProvider>
        </main>

        <footer className="border-t border-white/[0.08] bg-[#090b0f]">
          <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="font-medium text-slate-400">{en.footer.disclaimer}</p>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/sources" className="text-slate-400 hover:text-slate-200">
                Data sources &amp; limitations
              </Link>
              <p>{en.footer.pastPerformance}</p>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
