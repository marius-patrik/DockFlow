export function stepVolume(volume: number, direction: 1 | -1, step = 0.05): number {
  if (!Number.isFinite(volume)) return direction > 0 ? step : 0;
  return Math.min(1, Math.max(0, Math.round((volume + direction * step) * 100) / 100));
}
