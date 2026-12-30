import { exportUnitScale } from './export-unit-scale';
import type { CadExportBody, CadExportUnit } from './part-01';

/** Apply unit scale (+ optional Z-up → Y-up) to a body's positions. */
export function transformedPositions(
  body: CadExportBody,
  unit: CadExportUnit,
  yUp = false,
): number[] {
  const scale = exportUnitScale(unit);
  const out = new Array<number>(body.positions.length);
  for (let i = 0; i < body.positions.length; i += 3) {
    const x = (body.positions[i] ?? 0) * scale;
    const y = (body.positions[i + 1] ?? 0) * scale;
    const z = (body.positions[i + 2] ?? 0) * scale;
    if (yUp) {
      out[i] = x;
      out[i + 1] = z;
      out[i + 2] = -y;
    } else {
      out[i] = x;
      out[i + 1] = y;
      out[i + 2] = z;
    }
  }
  return out;
}
