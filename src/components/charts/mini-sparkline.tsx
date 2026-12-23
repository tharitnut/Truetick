'use client';

export function MiniSparkline({
  ticker,
  points,
  positive,
}: {
  ticker: string;
  points: { date: string; close: number }[];
  positive: boolean;
}) {
  if (points.length < 2) {
    return <span className="text-xs text-slate-400">—</span>;
  }

  const width = 96;
  const height = 28;
  const pad = 2;
  const values = points.map((p) => p.close);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const coords = points.map((p, i) => {
    const x = pad + (i / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((p.close - min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const first = points[0];
  const last = points[points.length - 1];
  const stroke = positive ? '#10b981' : '#f43f5e';
  const label = `${ticker} ${points.length}-day trend from ${first.close.toFixed(2)} (${first.date}) to ${last.close.toFixed(2)} (${last.date})`;

  return (
    <svg
      role="img"
      aria-label={label}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible"
    >
      <title>{label}</title>
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
    </svg>
  );
}
