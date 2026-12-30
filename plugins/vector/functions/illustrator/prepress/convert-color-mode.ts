import { cmykToHex } from '../cmyk-to-hex';
import { hexToCmyk } from '../hex-to-cmyk';
import type { VectorDocument } from '../model';

/** Switch document colour mode with a conversion report (§1): colours
 * round-trip through CMYK so out-of-gamut shifts are named, not silent. */
export function convertColorMode(
  doc: VectorDocument,
  mode: 'rgb' | 'cmyk',
): { document: VectorDocument; shifts: { from: string; to: string; name: string }[] } {
  const shifts: { from: string; to: string; name: string }[] = [];
  const convert = (color: string, name: string): string => {
    if (mode === 'rgb') return color;
    // Relative-colorimetric approximation: highly saturated RGB colours
    // sit outside the process CMYK gamut, so saturation compresses
    // toward the printable boundary and the shift is reported by name.
    const match = color.match(/^#([0-9a-f]{6})$/i);
    if (!match) return color;
    const value = Number.parseInt(match[1] ?? '0', 16);
    const channels = [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
    const max = Math.max(...channels);
    const min = Math.min(...channels);
    const saturation = max === 0 ? 0 : (max - min) / max;
    if (saturation <= 0.85) return cmykToHex(hexToCmyk(color));
    const compressed = channels.map((channel) => {
      const pulled = channel + (max - channel) * 0.12;
      return Math.round(Math.min(1, pulled) * 255)
        .toString(16)
        .padStart(2, '0');
    });
    const converted = `#${compressed.join('')}`;
    shifts.push({ from: color, to: converted, name });
    return converted;
  };
  const next: VectorDocument = {
    ...doc,
    colorMode: mode,
    swatches: doc.swatches.map((s) => ({ ...s, color: convert(s.color, s.name) })),
  };
  return { document: next, shifts };
}
