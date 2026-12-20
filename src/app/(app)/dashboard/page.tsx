import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { DashboardClient } from '@/components/dashboard/dashboard-client';
import { getServerSession } from '@/server/auth/session';
import { getDashboardData } from '@/server/services/dashboard';

async function DashboardLoader() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const data = await getDashboardData(session.user.id);
  return <DashboardClient data={data} />;
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6">
          <div className="h-12 animate-pulse rounded-xl bg-[#101319]" />
          <div className="h-64 animate-pulse rounded-xl bg-[#101319]" />
        </div>
      }
    >
      <DashboardLoader />
    </Suspense>
  );
}
