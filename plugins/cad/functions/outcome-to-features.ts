import type { CadGenerativeOutcome, CadPrimitiveFeature } from '../cad-types';
import type { Vec3 } from './generative';
import { gridIndex } from './generative-grid-index';

/**
 * Outcome → editable solid: kept voxels (density ≥ threshold) merged
 * into run-length box primitive features along X, grouped in the
 * timeline. Voxel-derived (not surface-fitted B-rep); every box is a
 * normal editable feature.
 */
export function outcomeToFeatures(
  outcome: CadGenerativeOutcome,
  threshold = 0.5,
  idPrefix = 'generative',
): CadPrimitiveFeature[] {
  const size = outcome.elementSizeMm;
  const grid = gridIndex(outcome.elementCentres, size);
  const rows = new Map<string, Array<{ x: number; centre: Vec3 }>>();
  outcome.densities.forEach((density, e) => {
    if (density < threshold) return;
    const [x, y, z] = grid.coords[e]!;
    const key = `${y},${z}`;
    const row = rows.get(key) ?? [];
    row.push({
      x,
      centre: [
        outcome.elementCentres[e * 3] ?? 0,
        outcome.elementCentres[e * 3 + 1] ?? 0,
        outcome.elementCentres[e * 3 + 2] ?? 0,
      ],
    });
    rows.set(key, row);
  });
  const features: CadPrimitiveFeature[] = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    let runStart = row[0]!;
    let previous = row[0]!;
    const flush = () => {
      const length = previous.x - runStart.x + 1;
      features.push({
        id: `${idPrefix}-${features.length + 1}`,
        kind: 'primitive',
        name: `Generative ${outcome.method} ${features.length + 1}`,
        shape: 'box',
        size: [length * size[0], size[1], size[2]],
        origin: [
          (runStart.centre[0] + previous.centre[0]) / 2,
          runStart.centre[1],
          runStart.centre[2],
        ],
        operation: features.length === 0 ? 'new' : 'join',
      });
    };
    for (const cell of row.slice(1)) {
      if (cell.x === previous.x + 1) {
        previous = cell;
      } else {
        flush();
        runStart = cell;
        previous = cell;
      }
    }
    flush();
  }
  return features.slice(0, 2000);
}
