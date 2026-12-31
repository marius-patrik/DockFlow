/** Excel nice-number axis: 1/2/5 x 10^n steps covering the data. */
export function niceAxis(
  dataMin: number,
  dataMax: number,
  options: {
    min?: number | undefined;
    max?: number | undefined;
    majorUnit?: number | undefined;
    logScale?: boolean | undefined;
  } = {},
): { min: number; max: number; step: number; ticks: number[] } {
  if (options.logScale) {
    const lo = Math.floor(Math.log10(Math.max(options.min ?? dataMin, 1e-9)));
    const hi = Math.ceil(Math.log10(Math.max(options.max ?? dataMax, 10 ** (lo + 1))));
    const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => 10 ** (lo + i));
    return { min: 10 ** lo, max: 10 ** hi, step: 10, ticks };
  }
  let min = options.min ?? Math.min(0, dataMin);
  let max = options.max ?? Math.max(0, dataMax);
  if (min === max) max = min + 1;
  const rawStep = options.majorUnit ?? (max - min) / 5;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step =
    options.majorUnit ?? ([1, 2, 5, 10].find((m) => m * magnitude >= rawStep) ?? 10) * magnitude;
  if (options.min === undefined) min = Math.floor(min / step) * step;
  if (options.max === undefined) max = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step / 1e9 && ticks.length < 1000; v += step)
    ticks.push(Math.round(v / step) * step);
  return { min, max, step, ticks };
}
