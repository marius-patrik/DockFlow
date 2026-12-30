export function gridSnapPoint(
  x: number,
  y: number,
  gridMm: number,
  snapEnabled: boolean,
  override = false,
): [number, number] {
  if (!snapEnabled || override || !(gridMm > 0)) return [x, y];
  return [Math.round(x / gridMm) * gridMm, Math.round(y / gridMm) * gridMm];
}
