import Decimal from 'decimal.js';

/**
 * Format a decimal string to a fixed number of decimal places (default 2: ##.00)
 * without floating-point precision loss.
 */
export function formatFixed(value: string, decimals = 2): string {
  try {
    const d = new Decimal(value.trim());
    if (!d.isFinite()) return value;
    return d.toFixed(decimals);
  } catch {
    return value;
  }
}
