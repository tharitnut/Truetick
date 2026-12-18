export const en = {
  appName: 'Truetick',
  tagline: 'Follow US stocks with prices, charts, real-source news, and transparent analysis.',
  banners: {
    sampleData: 'SAMPLE DATA — Mock providers are active. Quotes, charts, and news below are synthetic.',
  },
  footer: {
    disclaimer: 'Informational only, not investment advice.',
    pastPerformance: 'Past prices do not predict future results.',
  },
  nav: {
    home: 'Home',
    dashboard: 'Dashboard',
    watchlist: 'Watchlist',
  },
  home: {
    title: 'US Stock Watchlist & Verifiable News',
    description:
      'Track US equities with source-attributed prices, verbatim news from official filings and outlets, and rule-based technical indicators.',
    phaseNote: 'Phase 1 foundation shell. Sign-in, watchlist, live quotes, news, and analysis come in upcoming phases.',
  },
  market: {
    sessions: {
      open: 'Market Open',
      closed: 'Market Closed',
      pre: 'Pre-Market',
      post: 'After Hours',
    },
    delays: {
      realtime: 'real-time',
      delayed15: 'delayed 15 min',
      eod: 'end of day',
    },
  },
} as const;

export type I18nMessages = typeof en;
