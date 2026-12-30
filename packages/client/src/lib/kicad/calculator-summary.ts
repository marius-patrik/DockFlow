/** Human-readable one-line summary, insertable as schematic/board text. */
export function calculatorSummary(name: string, result: Record<string, unknown>): string {
  const parts = Object.entries(result)
    .filter(([, value]) => typeof value === 'number' && Number.isFinite(value))
    .map(([key, value]) => `${key}=${Number((value as number).toPrecision(4))}`);
  return `${name}: ${parts.join(' ')}`;
}
