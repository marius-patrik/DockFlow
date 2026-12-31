import { hexToLab } from '../hex-to-lab';
import { mapDocumentColors } from '../map-document-colors';
import type { VectorDocument } from '../model';
import { usedColors } from '../used-colors';
import { clamp } from './clamp';
import { labDistance } from './lab-distance';

/** Reduce artwork to N colours (deterministic greedy Lab clustering). */
export function reduceColors(
  doc: VectorDocument,
  count: number,
  sort: 'frequency' | 'lightness' = 'frequency',
): { document: VectorDocument; mapping: Record<string, string> } {
  const colors = usedColors(doc);
  const target = clamp(Math.round(count), 1, Math.max(1, colors.length));
  if (colors.length <= target) return { document: doc, mapping: {} };
  const ordered =
    sort === 'lightness' ? [...colors].sort((a, b) => hexToLab(a).l - hexToLab(b).l) : colors;
  // Farthest-point seeding, then nearest-centre assignment.
  const centres: string[] = [ordered[0] ?? '#000000'];
  while (centres.length < target) {
    let best = ordered[0];
    if (best === undefined) break;
    let bestDistance = -1;
    for (const color of ordered) {
      const d = Math.min(...centres.map((c) => labDistance(color, c)));
      if (d > bestDistance) {
        bestDistance = d;
        best = color;
      }
    }
    centres.push(best);
  }
  const mapping: Record<string, string> = {};
  for (const color of colors) {
    let best = centres[0] ?? color;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const centre of centres) {
      const d = labDistance(color, centre);
      if (d < bestDistance) {
        bestDistance = d;
        best = centre;
      }
    }
    if (best !== color) mapping[color] = best;
  }
  return { document: mapDocumentColors(doc, (c) => mapping[c.toLowerCase()] ?? c), mapping };
}
