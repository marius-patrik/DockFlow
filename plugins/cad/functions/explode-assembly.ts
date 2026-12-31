import { applyMatrix } from './apply-matrix';
import type { CadAssemblyEvaluation, CadMatrix } from './assembly';
import { translationMatrix } from './assembly-translation-matrix';
import { multiplyMatrix } from './multiply-matrix';

/**
 * Exploded view: offset each instance away from the assembly centre
 * (mean instance origin) by factor × its distance, deeper instances
 * travelling further. Returns instanceId → exploded matrix.
 */
export function explodeAssembly(
  evaluation: CadAssemblyEvaluation,
  factor: number,
): Record<string, CadMatrix> {
  const origins = evaluation.instances.map((entry) => applyMatrix(entry.matrix, [0, 0, 0]));
  const centre = [0, 1, 2].map(
    (axis) =>
      origins.reduce((sum, origin) => sum + (origin[axis] ?? 0), 0) / Math.max(1, origins.length),
  );
  const out: Record<string, CadMatrix> = {};
  evaluation.instances.forEach((entry, index) => {
    const origin = origins[index]!;
    const delta = origin.map(
      (value, axis) => (value - (centre[axis] ?? 0)) * factor * (1 + entry.depth * 0.5),
    ) as [number, number, number];
    out[entry.instance.id] = multiplyMatrix(translationMatrix(delta), entry.matrix);
  });
  return out;
}
