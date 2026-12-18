export const en = {
  appName: 'Truetick',
  tagline: 'Follow US stocks with prices, charts, real-source news, and transparent analysis.',
  banners: {
    sampleData:
      'SAMPLE DATA — Mock providers are active. Quotes, charts, and news below are synthetic.',
  },
  footer: {
    disclaimer: 'Informational only, not investment advice.',
    pastPerformance: 'Past prices do not predict future results.',
  },
  nav: {
    home: 'Home',
    dashboard: 'Dashboard',
    watchlist: 'Watchlist',
    signIn: 'Sign in',
    signOut: 'Sign out',
  },
  home: {
    title: 'US Stock Watchlist & Verifiable News',
    description:
      'Track US equities with source-attributed prices, verbatim news from official filings and outlets, and rule-based technical indicators.',
    ctaWatchlist: 'Open Watchlist',
    ctaSignIn: 'Sign in with GitHub',
  },
  auth: {
    title: 'Sign in to Truetick',
    subtitle: 'Use your GitHub account to manage your personal watchlist and alerts.',
    githubButton: 'Continue with GitHub',
    signingIn: 'Redirecting to GitHub...',
    errorGeneric: 'Could not start sign-in. Please try again.',
  },
  watchlist: {
    title: 'My Watchlist',
    searchLabel: 'Search US stocks',
    searchPlaceholder: 'Search by ticker or company name (e.g. AAPL, MSFT)...',
    searching: 'Searching...',
    noResults: 'No matching symbols found.',
    follow: 'Follow',
    following: 'Following',
    unfollow: 'Unfollow',
    emptyTitle: 'Your watchlist is empty',
    emptyDescription: 'Search for a US stock above and click Follow to start tracking it.',
    loading: 'Loading your watchlist...',
    errorLoad: 'Could not load your watchlist.',
    retry: 'Retry',
    notePlaceholder: 'Add a private note (max 500 chars)...',
    saveNote: 'Save note',
    savingNote: 'Saving...',
    columns: {
      symbol: 'Symbol',
      exchange: 'Exchange',
      price: 'Price & Change',
      provenance: 'Source & As-Of',
      note: 'Private Note',
      actions: 'Actions',
    },
    noQuote: 'Quote unavailable',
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
