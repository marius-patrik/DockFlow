/** `4px`, `4.5px`, `-2px` — one decimal at most, no trailing zero. */
export function formatProbeValue(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Object.is(rounded, -0) ? 0 : rounded}px`;
}
