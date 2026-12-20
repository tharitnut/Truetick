import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const marketEnum = pgEnum('market', ['US']);
export const currencyEnum = pgEnum('currency', ['USD']);
export const sessionEnum = pgEnum('market_session', ['open', 'closed', 'pre', 'post']);
export const sourceTierEnum = pgEnum('source_tier', ['A', 'B']);
export const analysisKindEnum = pgEnum('analysis_kind', ['indicators', 'llm']);
export const alertConditionEnum = pgEnum('alert_condition', ['above', 'below']);

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
});

export const accounts = pgTable('accounts', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const verifications = pgTable('verifications', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
});

export const symbols = pgTable(
  'symbols',
  {
    id: serial('id').primaryKey(),
    market: marketEnum('market').default('US').notNull(),
    ticker: text('ticker').notNull(),
    name: text('name').notNull(),
    exchange: text('exchange').notNull(),
    currency: currencyEnum('currency').default('USD').notNull(),
    providerSymbol: jsonb('provider_symbol').$type<Record<string, string>>().default({}).notNull(),
  },
  (table) => [uniqueIndex('symbols_market_ticker_idx').on(table.market, table.ticker)]
);

export const watchlistItems = pgTable(
  'watchlist_items',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    symbolId: integer('symbol_id')
      .notNull()
      .references(() => symbols.id, { onDelete: 'cascade' }),
    note: text('note'),
    addedAt: timestamp('added_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.symbolId] }),
    index('watchlist_items_user_id_idx').on(table.userId),
  ]
);

export const quotes = pgTable('quotes', {
  symbolId: integer('symbol_id')
    .primaryKey()
    .references(() => symbols.id, { onDelete: 'cascade' }),
  price: numeric('price', { precision: 18, scale: 6 }).notNull(),
  change: numeric('change', { precision: 18, scale: 6 }).notNull(),
  changePct: numeric('change_pct', { precision: 10, scale: 4 }).notNull(),
  currency: currencyEnum('currency').default('USD').notNull(),
  asOf: timestamp('as_of', { withTimezone: true }).notNull(),
  delayMinutes: integer('delay_minutes'),
  session: sessionEnum('session').notNull(),
  source: text('source').notNull(),
  fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
});

export const candlesDaily = pgTable(
  'candles_daily',
  {
    symbolId: integer('symbol_id')
      .notNull()
      .references(() => symbols.id, { onDelete: 'cascade' }),
    date: date('date', { mode: 'string' }).notNull(),
    open: numeric('open', { precision: 18, scale: 6 }).notNull(),
    high: numeric('high', { precision: 18, scale: 6 }).notNull(),
    low: numeric('low', { precision: 18, scale: 6 }).notNull(),
    close: numeric('close', { precision: 18, scale: 6 }).notNull(),
    volume: bigint('volume', { mode: 'number' }).notNull(),
    adjusted: boolean('adjusted').default(false).notNull(),
    source: text('source').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.symbolId, table.date] }),
    index('candles_daily_symbol_date_desc_idx').on(table.symbolId, table.date.desc()),
  ]
);

export const newsItems = pgTable(
  'news_items',
  {
    id: serial('id').primaryKey(),
    sourceName: text('source_name').notNull(),
    sourceTier: sourceTierEnum('source_tier').notNull(),
    title: text('title').notNull(),
    urlCanonical: text('url_canonical').notNull().unique(),
    urlOriginal: text('url_original').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
    snippet: text('snippet'),
    language: text('language').default('en').notNull(),
    rawHash: text('raw_hash').notNull(),
  },
  (table) => [index('news_items_published_at_desc_idx').on(table.publishedAt.desc())]
);

export const newsSymbols = pgTable(
  'news_symbols',
  {
    newsId: integer('news_id')
      .notNull()
      .references(() => newsItems.id, { onDelete: 'cascade' }),
    symbolId: integer('symbol_id')
      .notNull()
      .references(() => symbols.id, { onDelete: 'cascade' }),
    matchBasis: text('match_basis').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.newsId, table.symbolId] }),
    index('news_symbols_symbol_id_idx').on(table.symbolId),
  ]
);

export const analysisRuns = pgTable('analysis_runs', {
  id: serial('id').primaryKey(),
  symbolId: integer('symbol_id')
    .notNull()
    .references(() => symbols.id, { onDelete: 'cascade' }),
  kind: analysisKindEnum('kind').notNull(),
  inputs: jsonb('inputs').$type<Record<string, unknown>>().notNull(),
  output: jsonb('output').$type<Record<string, unknown>>().notNull(),
  model: text('model'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const alerts = pgTable('alerts', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  symbolId: integer('symbol_id')
    .notNull()
    .references(() => symbols.id, { onDelete: 'cascade' }),
  condition: alertConditionEnum('condition').notNull(),
  threshold: numeric('threshold', { precision: 18, scale: 6 }).notNull(),
  active: boolean('active').default(true).notNull(),
  triggeredAt: timestamp('triggered_at', { withTimezone: true }),
});

export const providerStatus = pgTable('provider_status', {
  sourceKey: text('source_key').primaryKey(),
  sourceName: text('source_name').notNull(),
  lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }).defaultNow().notNull(),
  lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
  lastError: text('last_error'),
});

export const refreshRuns = pgTable('refresh_runs', {
  id: serial('id').primaryKey(),
  lockKey: text('lock_key').notNull().unique(),
  leaseUntil: timestamp('lease_until', { withTimezone: true }).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  summary: jsonb('summary').$type<Record<string, unknown>>(),
});
