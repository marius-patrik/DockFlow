import type { GradientPaint } from './model';

const hexToRgb = (hex: string): [number, number, number] => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return [0, 0, 0];
  const value = Number.parseInt(match[1] ?? '0', 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const rgbToHex = ([r, g, b]: [number, number, number]): string =>
  `#${[r, g, b]
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

export function gradientColorAt(gradient: GradientPaint, t: number): string {
  const stops = [...gradient.stops].sort((a, b) => a.offset - b.offset);
  const firstStop = stops[0];
  const last = stops[stops.length - 1];
  if (!firstStop || !last) return '#000000';
  if (t <= firstStop.offset) return firstStop.color;
  if (t >= last.offset) return last.color;
  for (let i = 1; i < stops.length; i++) {
    const stop = stops[i];
    const prevStop = stops[i - 1];
    if (!stop || !prevStop) continue;
    if (t <= stop.offset) {
      const span = stop.offset - prevStop.offset || 1;
      const local = (t - prevStop.offset) / span;
      const a = hexToRgb(prevStop.color);
      const b = hexToRgb(stop.color);
      return rgbToHex([
        a[0] + (b[0] - a[0]) * local,
        a[1] + (b[1] - a[1]) * local,
        a[2] + (b[2] - a[2]) * local,
      ]);
    }
  }
  return last.color;
}
