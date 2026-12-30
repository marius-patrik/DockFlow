import type { WidthPoint } from './model';

/** Width at an arc-length fraction, interpolating the profile. */
export function widthProfileAt(profile: WidthPoint[], t: number, baseWidth: number): number {
  if (profile.length === 0) return baseWidth;
  const sorted = [...profile].sort((a, b) => a.position - b.position);
  const firstStop = sorted[0];
  const lastStop = sorted[sorted.length - 1];
  if (!firstStop || !lastStop) return baseWidth;
  if (t <= firstStop.position) return firstStop.width;
  for (let i = 1; i < sorted.length; i++) {
    const stop = sorted[i];
    const prevStop = sorted[i - 1];
    if (!stop || !prevStop) continue;
    if (t <= stop.position) {
      const span = stop.position - prevStop.position || 1;
      const f = (t - prevStop.position) / span;
      return prevStop.width + (stop.width - prevStop.width) * f;
    }
  }
  return lastStop.width;
}
