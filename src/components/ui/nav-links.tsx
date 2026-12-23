'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { en } from '@/lib/i18n/en';

const NAV_ITEMS = [
  { href: '/watchlist', label: en.nav.watchlist },
  { href: '/news', label: 'News' },
  { href: '/dashboard', label: en.nav.dashboard },
] as const;

export function NavLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="flex items-center gap-1 text-sm">
      {NAV_ITEMS.map((item) => {
        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex min-h-[40px] items-center rounded-lg px-3 py-1.5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-emerald-400 sm:min-h-0 ${
              isActive
                ? 'bg-white/[0.08] text-slate-100'
                : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
