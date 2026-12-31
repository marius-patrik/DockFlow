import { hexToHsb } from '../hex-to-hsb';
import { hsbToHex } from '../hsb-to-hex';
import { mapDocumentColors } from '../map-document-colors';
import type { VectorDocument } from '../model';
import { saturateHex } from '../saturate-hex';
import { usedColors } from '../used-colors';
import { clamp } from './clamp';
import { seededRandom } from './seeded-random';

export function randomiseColors(
  doc: VectorDocument,
  mode: 'order' | 'brightness' | 'saturation',
  seed = 1,
): VectorDocument {
  const colors = usedColors(doc);
  const random = seededRandom(seed);
  if (mode === 'order') {
    const shuffled = [...colors];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const current = shuffled[i];
      const swap = shuffled[j];
      if (current !== undefined && swap !== undefined) {
        shuffled[i] = swap;
        shuffled[j] = current;
      }
    }
    const mapping = new Map(colors.map((c, i) => [c, shuffled[i] ?? c]));
    return mapDocumentColors(doc, (c) => mapping.get(c.toLowerCase()) ?? c);
  }
  const shifts = new Map(colors.map((c) => [c, (random() - 0.5) * 60]));
  return mapDocumentColors(doc, (c) => {
    const shift = shifts.get(c.toLowerCase()) ?? 0;
    if (mode === 'saturation') return saturateHex(c, shift);
    const { h, s, b } = hexToHsb(c);
    return hsbToHex({ h, s, b: clamp(b + shift, 0, 100) });
  });
}
