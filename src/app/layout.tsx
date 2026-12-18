import type { Metadata } from 'next';
import Link from 'next/link';
import { Geist, Geist_Mono } from 'next/font/google';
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
      <body className="min-h-full flex flex-col bg-slate-950 text-slate-100">
        {showSampleBanner && (
          <div
            role="status"
            className="w-full bg-amber-400 px-4 py-2 text-center text-xs font-semibold tracking-wide text-slate-950"
          >
            {en.banners.sampleData}
          </div>
        )}

        <header className="border-b border-slate-800 bg-slate-900/70">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
            <Link href="/" className="text-lg font-bold tracking-tight text-white">
              {en.appName}
            </Link>
            <nav className="flex items-center gap-4 text-sm text-slate-300">
              <Link href="/watchlist" className="hover:text-white">
                {en.nav.watchlist}
              </Link>
              <Link href="/dashboard" className="hover:text-white">
                {en.nav.dashboard}
              </Link>
            </nav>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
          <QueryProvider>{children}</QueryProvider>
        </main>

        <footer className="border-t border-slate-800 bg-slate-900/50">
          <div className="mx-auto flex max-w-5xl flex-col gap-1 px-6 py-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-medium text-slate-300">{en.footer.disclaimer}</p>
            <p>{en.footer.pastPerformance}</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
