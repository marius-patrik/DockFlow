import type { CadHoleFeature } from '../cad-types';

export function holeCallout(hole: CadHoleFeature): string {
  const parts = [
    `⌀${hole.diameter.toFixed(2)}`,
    hole.throughAll ? 'THRU' : `↧${hole.depth.toFixed(2)}`,
  ];
  if (hole.holeType === 'counterbore' && hole.counterboreDiameter)
    parts.push(
      `⌴⌀${hole.counterboreDiameter.toFixed(2)} ↧${(hole.counterboreDepth ?? 0).toFixed(2)}`,
    );
  if (hole.holeType === 'countersink' && hole.countersinkDiameter)
    parts.push(
      `⌵⌀${hole.countersinkDiameter.toFixed(2)} × ${(hole.countersinkAngle ?? 82).toFixed(0)}°`,
    );
  if (hole.holeType === 'spotface' && hole.counterboreDiameter)
    parts.push(`spotface ⌀${hole.counterboreDiameter.toFixed(2)}`);
  return parts.join(' ');
}
