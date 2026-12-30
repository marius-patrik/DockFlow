export function formatFormulaValue(value: number, format?: string): string {
  if (!format) return String(Math.round(value * 1e10) / 1e10);
  if (format.includes('%')) return `${(value * 100).toFixed(format.includes('.00') ? 2 : 0)}%`;
  const decimals = /\.0+/.exec(format)?.[0].length ? (/\.0+/.exec(format)?.[0].length ?? 1) - 1 : 0;
  const grouped = format.includes(',');
  const prefix = /^[^#0]*/.exec(format)?.[0] ?? '';
  const rendered = value.toLocaleString('en-GB', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: grouped,
  });
  return `${prefix}${rendered}`;
}
