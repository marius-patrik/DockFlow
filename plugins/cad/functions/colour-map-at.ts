import { getCadHost } from '../components/cad-host/get-cad-host';
import { CAD_COLOUR_MAPS } from './accessibility';
import type { CadAccessibilityState } from './cad-types';

function toHex(value: number): string {
  return Math.round(Math.min(255, Math.max(0, value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
}

/** Sample a colour map at fraction 0..1 (linear interpolation, clamped). */
export function colourMapAt(
  map: CadAccessibilityState['prefs']['colourMap'],
  fraction: number,
): string {
  const stops = CAD_COLOUR_MAPS[map].stops;
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const position = clamped * (stops.length - 1);
  const lower = Math.min(stops.length - 2, Math.floor(position));
  const mix = position - lower;
  const a = getCadHost().music.hexToRgb(stops[lower] as string) ?? { r: 0, g: 0, b: 0 };
  const b = getCadHost().music.hexToRgb(stops[lower + 1] as string) ?? a;
  return `#${toHex(a.r + (b.r - a.r) * mix)}${toHex(a.g + (b.g - a.g) * mix)}${toHex(a.b + (b.b - a.b) * mix)}`;
}
