import { en } from '@/lib/i18n/en';

export default function HomePage() {
  return (
    <section className="space-y-4">
      <h1 className="text-3xl font-bold tracking-tight text-white">{en.home.title}</h1>
      <p className="max-w-2xl text-base text-slate-300">{en.home.description}</p>
      <p className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm text-slate-400">
        {en.home.phaseNote}
      </p>
    </section>
  );
}
