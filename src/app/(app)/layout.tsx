import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { SignOutButton } from '@/components/ui/sign-out-button';
import { getServerSession } from '@/server/auth/session';

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#101319] px-4 py-2.5 text-xs text-slate-400">
        <span>
          Signed in as <strong className="font-medium text-slate-200">{session.user.name}</strong>{' '}
          <span className="text-slate-400">({session.user.email})</span>
        </span>
        <SignOutButton />
      </div>
      {children}
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="h-10 rounded-xl bg-[#101319]" />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
