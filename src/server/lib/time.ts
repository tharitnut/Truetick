export type Market = 'US';
export type MarketSession = 'open' | 'closed' | 'pre' | 'post';

interface MarketSchedule {
  timeZone: string;
  preOpenMinutes: number;
  openMinutes: number;
  closeMinutes: number;
  postCloseMinutes: number;
  holidays: Set<string>; // YYYY-MM-DD in exchange local time
}

/**
 * Market schedules keyed by market code. Kept extensible so additional markets
 * (e.g. TH / SET in Asia/Bangkok) can be added without changing callers.
 */
const MARKET_SCHEDULES: Record<Market, MarketSchedule> = {
  US: {
    timeZone: 'America/New_York',
    preOpenMinutes: 4 * 60, // 04:00 ET
    openMinutes: 9 * 60 + 30, // 09:30 ET
    closeMinutes: 16 * 60, // 16:00 ET
    postCloseMinutes: 20 * 60, // 20:00 ET
    holidays: new Set([
      // 2025 NYSE/Nasdaq holidays
      '2025-01-01',
      '2025-01-09',
      '2025-01-20',
      '2025-02-17',
      '2025-04-18',
      '2025-05-26',
      '2025-06-19',
      '2025-07-04',
      '2025-09-01',
      '2025-11-27',
      '2025-12-25',
      // 2026 NYSE/Nasdaq holidays
      '2026-01-01',
      '2026-01-19',
      '2026-02-16',
      '2026-04-03',
      '2026-05-25',
      '2026-06-19',
      '2026-07-03',
      '2026-09-07',
      '2026-11-26',
      '2026-12-25',
    ]),
  },
};

export interface ExchangeLocalParts {
  dateStr: string; // YYYY-MM-DD
  weekday: number; // 0 = Sun, 6 = Sat
  minutesOfDay: number;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getExchangeLocalParts(date: Date, timeZone: string): ExchangeLocalParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const year = get('year');
  const month = get('month');
  const day = get('day');
  const rawHour = Number(get('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get('minute'));
  const weekday = WEEKDAY_MAP[get('weekday')] ?? 0;

  return {
    dateStr: `${year}-${month}-${day}`,
    weekday,
    minutesOfDay: hour * 60 + minute,
  };
}

export function isMarketTradingDay(market: Market, date: Date): boolean {
  const schedule = MARKET_SCHEDULES[market];
  const local = getExchangeLocalParts(date, schedule.timeZone);
  if (local.weekday === 0 || local.weekday === 6) {
    return false;
  }
  return !schedule.holidays.has(local.dateStr);
}

export function getMarketSession(market: Market, date: Date = new Date()): MarketSession {
  const schedule = MARKET_SCHEDULES[market];
  const local = getExchangeLocalParts(date, schedule.timeZone);

  if (local.weekday === 0 || local.weekday === 6 || schedule.holidays.has(local.dateStr)) {
    return 'closed';
  }

  const m = local.minutesOfDay;
  if (m >= schedule.openMinutes && m < schedule.closeMinutes) {
    return 'open';
  }
  if (m >= schedule.preOpenMinutes && m < schedule.openMinutes) {
    return 'pre';
  }
  if (m >= schedule.closeMinutes && m < schedule.postCloseMinutes) {
    return 'post';
  }
  return 'closed';
}

function getNextMarketBoundary(
  market: Market,
  boundary: 'open' | 'close',
  from: Date = new Date()
): Date {
  const schedule = MARKET_SCHEDULES[market];
  const targetMinutes = boundary === 'open' ? schedule.openMinutes : schedule.closeMinutes;
  for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
    const probe = new Date(from.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const local = getExchangeLocalParts(probe, schedule.timeZone);
    if (local.weekday === 0 || local.weekday === 6 || schedule.holidays.has(local.dateStr)) {
      continue;
    }

    const boundaryUtc = exchangeLocalToUtc(local.dateStr, targetMinutes, schedule.timeZone);
    if (boundaryUtc.getTime() > from.getTime()) {
      return boundaryUtc;
    }
  }
  return from;
}

/**
 * Find the next regular market open timestamp (UTC Date) after `from`.
 */
export function getNextMarketOpen(market: Market, from: Date = new Date()): Date {
  return getNextMarketBoundary(market, 'open', from);
}

/**
 * Find the next regular market close timestamp (UTC Date) after `from`.
 */
export function getNextMarketClose(market: Market, from: Date = new Date()): Date {
  return getNextMarketBoundary(market, 'close', from);
}

/**
 * Find the most recent regular market close timestamp (UTC Date) at or before `from`.
 */
export function getLastMarketClose(market: Market, from: Date = new Date()): Date {
  const schedule = MARKET_SCHEDULES[market];
  for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
    const probe = new Date(from.getTime() - dayOffset * 24 * 60 * 60 * 1000);
    const local = getExchangeLocalParts(probe, schedule.timeZone);
    if (local.weekday === 0 || local.weekday === 6 || schedule.holidays.has(local.dateStr)) {
      continue;
    }

    const closeUtc = exchangeLocalToUtc(local.dateStr, schedule.closeMinutes, schedule.timeZone);
    if (closeUtc.getTime() <= from.getTime()) {
      return closeUtc;
    }
  }
  return from;
}

/**
 * Convert an exchange local YYYY-MM-DD + minutesOfDay to a UTC Date,
 * using Intl to resolve DST offsets accurately without hardcoded offsets.
 */
function exchangeLocalToUtc(dateStr: string, minutesOfDay: number, timeZone: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const hh = Math.floor(minutesOfDay / 60);
  const mm = minutesOfDay % 60;

  // Initial UTC guess (treating wall clock as UTC), then adjust by observed offset
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
  const observed = getExchangeLocalParts(guess, timeZone);
  const [oy, om, od] = observed.dateStr.split('-').map(Number);
  const observedWallUtc = Date.UTC(
    oy,
    om - 1,
    od,
    Math.floor(observed.minutesOfDay / 60),
    observed.minutesOfDay % 60,
    0
  );
  const diffMs = observedWallUtc - guess.getTime();
  return new Date(guess.getTime() - diffMs);
}

/**
 * Format a timestamp in a user-specified or exchange time zone, always including the zone abbreviation.
 */
export function formatInTimeZone(
  date: Date | string,
  timeZone: string = 'America/New_York'
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  }).format(d);
}

export function getMarketTimeZone(market: Market): string {
  return MARKET_SCHEDULES[market].timeZone;
}
