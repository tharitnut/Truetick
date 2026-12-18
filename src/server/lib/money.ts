import Decimal from 'decimal.js';

export type DecimalString = string;

const CURRENCY_DECIMALS: Record<string, number> = {
  USD: 2,
  THB: 2,
};

function toDecimal(value: DecimalString): Decimal {
  try {
    const d = new Decimal(value.trim());
    if (!d.isFinite()) {
      throw new Error('Non-finite decimal');
    }
    return d;
  } catch {
    throw new Error(`Invalid decimal string: "${value}"`);
  }
}

export function addMoney(a: DecimalString, b: DecimalString): DecimalString {
  return toDecimal(a).plus(toDecimal(b)).toFixed();
}

export function subMoney(a: DecimalString, b: DecimalString): DecimalString {
  return toDecimal(a).minus(toDecimal(b)).toFixed();
}

export function mulMoney(a: DecimalString, b: DecimalString): DecimalString {
  return toDecimal(a).times(toDecimal(b)).toFixed();
}

export function divMoney(a: DecimalString, b: DecimalString, scale = 6): DecimalString {
  const divisor = toDecimal(b);
  if (divisor.isZero()) {
    throw new Error('Division by zero in divMoney');
  }
  return toDecimal(a).div(divisor).toDecimalPlaces(scale).toFixed();
}

export function compareMoney(a: DecimalString, b: DecimalString): -1 | 0 | 1 {
  const cmp = toDecimal(a).comparedTo(toDecimal(b));
  if (cmp < 0) return -1;
  if (cmp > 0) return 1;
  return 0;
}

/**
 * Compute percentage change ((current - previous) / previous) * 100 as a fixed-scale decimal string.
 */
export function pctChange(current: DecimalString, previous: DecimalString, scale = 2): DecimalString {
  const prev = toDecimal(previous);
  if (prev.isZero()) {
    throw new Error('Previous value cannot be zero in pctChange');
  }
  return toDecimal(current).minus(prev).div(prev).times(100).toFixed(scale);
}

/**
 * Format a decimal string with thousand separators and currency code without float conversion.
 */
export function formatMoney(
  value: DecimalString,
  currency: string = 'USD',
  decimals?: number
): string {
  const d = toDecimal(value);
  const dp = decimals ?? CURRENCY_DECIMALS[currency] ?? 2;
  const fixed = d.toFixed(dp);
  const isNegative = fixed.startsWith('-');
  const unsigned = isNegative ? fixed.slice(1) : fixed;
  const [intPart, fracPart] = unsigned.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const formatted = fracPart !== undefined ? `${withCommas}.${fracPart}` : withCommas;
  return `${isNegative ? '-' : ''}${formatted} ${currency}`;
}
