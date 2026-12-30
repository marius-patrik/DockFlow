/** Drag-scrub a number field: shift = precision (0.1×), ctrl = step
 * snapping. Backspace reset is `resetScrubValue`. */
export function scrubValue(
  start: number,
  deltaPx: number,
  options: { shift?: boolean; ctrl?: boolean; step?: number; perPixel?: number } = {},
): number {
  const perPixel = options.perPixel ?? 0.01;
  const scale = options.shift ? 0.1 : 1;
  let value = start + deltaPx * perPixel * scale;
  if (options.ctrl) {
    const step = options.step ?? 0.1;
    value = Math.round(value / step) * step;
  }
  return Math.round(value * 1e10) / 1e10;
}
