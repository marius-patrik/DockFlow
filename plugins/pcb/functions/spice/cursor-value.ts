/** Interpolated value at a cursor position on the sweep axis. */
export function cursorValue(sweep: number[], values: number[], at: number): number {
  if (sweep.length === 0) return 0;
  if (at <= (sweep[0] as number)) return values[0] ?? 0;
  for (let i = 1; i < sweep.length; i++) {
    if (at <= (sweep[i] as number)) {
      const span = (sweep[i] as number) - (sweep[i - 1] as number);
      const fraction = span === 0 ? 0 : (at - (sweep[i - 1] as number)) / span;
      return (values[i - 1] ?? 0) + fraction * ((values[i] ?? 0) - (values[i - 1] ?? 0));
    }
  }
  return values[values.length - 1] ?? 0;
}
