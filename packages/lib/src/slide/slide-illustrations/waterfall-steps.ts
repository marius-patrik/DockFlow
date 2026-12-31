export function waterfallSteps(
  values: number[],
): Array<{ start: number; delta: number; end: number }> {
  let running = 0;
  return values.map((delta) => {
    const start = running;
    running += delta;
    return { start, delta, end: running };
  });
}
