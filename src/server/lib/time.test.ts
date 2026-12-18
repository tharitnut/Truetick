import { describe, expect, it } from 'vitest';
import {
  formatInTimeZone,
  getMarketSession,
  getNextMarketOpen,
  isMarketTradingDay,
} from './time';

describe('US market calendar and DST handling', () => {
  it('detects open, pre-market, post-market, and closed sessions in EST (winter)', () => {
    // 2026-01-15 is a Thursday (EST = UTC-5)
    expect(getMarketSession('US', new Date('2026-01-15T14:29:00Z'))).toBe('pre'); // 09:29 ET
    expect(getMarketSession('US', new Date('2026-01-15T14:30:00Z'))).toBe('open'); // 09:30 ET
    expect(getMarketSession('US', new Date('2026-01-15T20:59:00Z'))).toBe('open'); // 15:59 ET
    expect(getMarketSession('US', new Date('2026-01-15T21:00:00Z'))).toBe('post'); // 16:00 ET
    expect(getMarketSession('US', new Date('2026-01-16T01:00:00Z'))).toBe('closed'); // 20:00 ET
  });

  it('handles US spring-forward DST transition (2026-03-08 -> EDT = UTC-4)', () => {
    // 2026-03-09 Monday after DST starts: 09:30 EDT is 13:30 UTC (not 14:30 UTC)
    expect(getMarketSession('US', new Date('2026-03-09T13:29:00Z'))).toBe('pre');
    expect(getMarketSession('US', new Date('2026-03-09T13:30:00Z'))).toBe('open');
    expect(getMarketSession('US', new Date('2026-03-09T20:00:00Z'))).toBe('post'); // 16:00 EDT
  });

  it('handles US fall-back DST transition (2026-11-01 -> EST = UTC-5)', () => {
    // 2026-11-02 Monday after DST ends: 09:30 EST is 14:30 UTC
    expect(getMarketSession('US', new Date('2026-11-02T14:29:00Z'))).toBe('pre');
    expect(getMarketSession('US', new Date('2026-11-02T14:30:00Z'))).toBe('open');
  });

  it('treats US market holidays and weekends as closed', () => {
    // 2026-07-03 is Independence Day (observed)
    expect(isMarketTradingDay('US', new Date('2026-07-03T15:00:00Z'))).toBe(false);
    expect(getMarketSession('US', new Date('2026-07-03T15:00:00Z'))).toBe('closed');

    // 2026-12-25 Christmas
    expect(getMarketSession('US', new Date('2026-12-25T15:00:00Z'))).toBe('closed');

    // Weekend
    expect(getMarketSession('US', new Date('2026-12-12T15:00:00Z'))).toBe('closed');
  });

  it('computes next market open skipping weekends and holidays', () => {
    // Friday 2026-07-03 is a holiday -> next open is Monday 2026-07-06 09:30 EDT (13:30 UTC)
    const nextOpen = getNextMarketOpen('US', new Date('2026-07-02T21:00:00Z'));
    expect(nextOpen.toISOString()).toBe('2026-07-06T13:30:00.000Z');
  });

  it('formats timestamps with explicit time zone', () => {
    const formatted = formatInTimeZone('2026-07-06T13:30:00Z', 'America/New_York');
    expect(formatted).toContain('09:30');
    expect(formatted).toContain('EDT');
  });
});
