import { normalizeThemeHex } from '@dockflow/lib/sheet/normalize-theme-hex';

/** Excel tint: positive mixes toward white, negative toward black. */
export function applyThemeTint(hex: string, tint: number): string {
  const base = normalizeThemeHex(hex) ?? '#000000';
  const n = Number.parseInt(base.slice(1), 16);
  const mix = (channel: number) =>
    Math.round(tint >= 0 ? channel + (255 - channel) * tint : channel * (1 + tint))
      .toString(16)
      .padStart(2, '0');
  return `#${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
}
