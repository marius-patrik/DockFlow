/** Nice axis ticks covering [min, max] with a 1/2/5×10^k step. */
export function axisTicks(min: number, max: number, majorUnit: number | null): number[] {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  let step = majorUnit && majorUnit > 0 ? majorUnit : 0;
  if (!step) {
    const raw = (max - min) / 5;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    step =
      [1, 2, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= raw) ??
      magnitude * 10;
  }
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let tick = start; tick <= max + step / 2 && ticks.length < 40; tick += step) {
    ticks.push(Math.round(tick * 1e6) / 1e6);
  }
  return ticks;
}
