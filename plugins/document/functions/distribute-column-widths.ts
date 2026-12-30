/** Even column widths (cm) across a total width. */
export function distributeColumnWidths(columns: number, totalCm = 16): number[] {
  const n = Math.min(63, Math.max(1, columns));
  return Array.from({ length: n }, () => Math.round((totalCm / n) * 100) / 100);
}
