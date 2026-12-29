/**
 * Format a numeric setting for display/editing (UX phase 32):
 * locale grouping and decimal separator, decimal places from the
 * field step (trailing zeros trimmed for step >= 1).
 */
import { stepDecimals } from './step-decimals';

export function formatNumericInput(
  value: number,
  options: { locale?: string | undefined; step?: number | undefined } = {},
): string {
  const step = options.step ?? 1;
  const decimals = stepDecimals(step);
  return new Intl.NumberFormat(options.locale ?? 'en', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}
