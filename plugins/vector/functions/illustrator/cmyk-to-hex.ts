import type { Cmyk } from './colour';

export function cmykToHex({ c, m, y, k }: Cmyk): string {
  const channel = (value: number) =>
    Math.round(
      255 *
        (1 - Math.min(100, Math.max(0, value)) / 100) *
        (1 - Math.min(100, Math.max(0, k)) / 100),
    )
      .toString(16)
      .padStart(2, '0');
  return `#${channel(c)}${channel(m)}${channel(y)}`;
}
