export function headingStyleId(level: number): string {
  return `heading-${Math.min(9, Math.max(1, Math.round(level)))}`;
}
