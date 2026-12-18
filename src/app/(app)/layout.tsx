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
      <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-2.5 text-xs text-slate-300">
        <span>
          Signed in as <strong className="text-white">{session.user.name}</strong> (
          {session.user.email})
        </span>
        <SignOutButton />
      </div>
      {children}
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p className="text-sm text-slate-400">Checking session...</p>}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
