import { describe, expect, it } from 'vitest';
import {
  addMoney,
  compareMoney,
  divMoney,
  formatMoney,
  mulMoney,
  pctChange,
  subMoney,
} from './money';

describe('money helpers (decimal string arithmetic)', () => {
  it('avoids floating point errors on 0.1 + 0.2', () => {
    expect(addMoney('0.1', '0.2')).toBe('0.3');
    expect(subMoney('0.3', '0.1')).toBe('0.2');
  });

  it('multiplies and divides accurately', () => {
    expect(mulMoney('123.45', '2')).toBe('246.9');
    expect(divMoney('100', '3', 4)).toBe('33.3333');
  });

  it('throws on division by zero', () => {
    expect(() => divMoney('10', '0')).toThrow();
  });

  it('compares decimal strings accurately', () => {
    expect(compareMoney('10.50', '10.5')).toBe(0);
    expect(compareMoney('99.99', '100.00')).toBe(-1);
    expect(compareMoney('100.01', '100.00')).toBe(1);
  });

  it('computes percentage change', () => {
    expect(pctChange('110', '100')).toBe('10.00');
    expect(pctChange('95', '100')).toBe('-5.00');
  });

  it('formats USD with thousand separators and fixed decimals', () => {
    expect(formatMoney('1234567.8', 'USD')).toBe('1,234,567.80 USD');
    expect(formatMoney('-42.5', 'USD')).toBe('-42.50 USD');
  });

  it('rejects non-finite values such as NaN and Infinity', () => {
    expect(() => addMoney('NaN', '1')).toThrow();
    expect(() => formatMoney('Infinity', 'USD')).toThrow();
  });
});
