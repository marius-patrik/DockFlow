import type { CadDesign } from '../cad-types';
import { applyMatrix } from './apply-matrix';
import { requireComponent } from './bodies-require-component';
import { multiplyMatrix } from './multiply-matrix';
import { transformMatrix } from './transform-matrix';

/**
 * Component origin planes/axes, independent of the root origin:
 * the definition origin frame (identity when unset), optionally
 * placed by an instance transform.
 */
export function componentOriginPlanes(
  design: CadDesign,
  definitionId: string,
  instanceId?: string,
) {
  const definition = (design.componentDefinitions ?? []).find((entry) => entry.id === definitionId);
  if (!definition) throw new Error(`unknown CAD component definition ${definitionId}`);
  let matrix = transformMatrix(
    definition.origin ?? { translation: [0, 0, 0], rotation: [0, 0, 0] },
  );
  if (instanceId) {
    const instance = requireComponent(design, instanceId);
    matrix = multiplyMatrix(transformMatrix(instance.transform), matrix);
  }
  const axis = (index: number): [number, number, number] => {
    const vector: [number, number, number] = [
      matrix[index] ?? 0,
      matrix[4 + index] ?? 0,
      matrix[8 + index] ?? 0,
    ];
    const length = Math.hypot(...vector) || 1;
    return [vector[0] / length, vector[1] / length, vector[2] / length];
  };
  const origin = applyMatrix(matrix, [0, 0, 0]);
  const axes = { x: axis(0), y: axis(1), z: axis(2) };
  return {
    definitionId,
    origin,
    axes,
    planes: [
      { name: 'XY' as const, origin, normal: axes.z, u: axes.x, v: axes.y },
      { name: 'XZ' as const, origin, normal: axes.y, u: axes.x, v: axes.z },
      { name: 'YZ' as const, origin, normal: axes.x, u: axes.y, v: axes.z },
    ],
    independent: definition.origin !== undefined,
  };
}
