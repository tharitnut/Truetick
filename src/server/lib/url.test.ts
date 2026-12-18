import { describe, expect, it } from 'vitest';
import { canonicalizeNewsUrl, isSafeHttpUrl } from './url';

describe('canonicalizeNewsUrl', () => {
  it('lowercases host, strips tracking params and fragments, normalizes trailing slash', () => {
    const input =
      'HTTPS://Example.COM/news/article-1/?utm_source=twitter&utm_medium=social&id=42&fbclid=abc#section-2';
    expect(canonicalizeNewsUrl(input)).toBe('https://example.com/news/article-1?id=42');
  });

  it('produces identical canonical URLs for duplicates differing only in utm params or trailing slash', () => {
    const a = 'https://news.example.com/post/123/?utm_campaign=fall&gclid=xyz';
    const b = 'https://NEWS.EXAMPLE.COM/post/123';
    expect(canonicalizeNewsUrl(a)).toBe(canonicalizeNewsUrl(b));
  });

  it('keeps root slash for domain-only URLs', () => {
    expect(canonicalizeNewsUrl('https://EXAMPLE.COM')).toBe('https://example.com/');
  });

  it('sorts remaining query parameters deterministically', () => {
    expect(canonicalizeNewsUrl('https://example.com/a?b=2&a=1')).toBe(
      'https://example.com/a?a=1&b=2'
    );
  });

  it('rejects unsafe schemes such as javascript: and data:', () => {
    expect(() => canonicalizeNewsUrl('javascript:alert(1)')).toThrow();
    expect(() => canonicalizeNewsUrl('data:text/html,<script>alert(1)</script>')).toThrow();
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('https://sec.gov/Archives/edgar/123')).toBe(true);
  });
});
