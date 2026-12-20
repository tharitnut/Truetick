import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { StockDetailClient } from '@/components/stocks/stock-detail-client';
import { StockDetailSkeleton } from '@/components/stocks/stock-detail-skeleton';
import { getServerSession } from '@/server/auth/session';
import { getStockDetail } from '@/server/services/stocks';

async function StockDetailLoader({
  params,
}: {
  params: Promise<{ market: string; ticker: string }>;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const { market, ticker } = await params;
  const initialData = await getStockDetail(session.user.id, market, ticker, '3M');
  if (!initialData) {
    notFound();
  }

  return <StockDetailClient initialData={initialData} />;
}

export default function StockPage({
  params,
}: {
  params: Promise<{ market: string; ticker: string }>;
}) {
  return (
    <Suspense fallback={<StockDetailSkeleton />}>
      <StockDetailLoader params={params} />
    </Suspense>
  );
}
