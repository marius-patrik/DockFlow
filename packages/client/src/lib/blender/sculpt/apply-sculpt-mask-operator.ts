import type { BlenderMesh } from '@/lib/blender/scene-types/object-types';
import { syncMultiresAfterEdit } from '@/lib/blender/sync-multires-after-edit';
import { cloneSculptMesh } from './clone-sculpt-mesh';
import { neighborLists } from './neighbor-lists';
import type { SculptMaskOperator } from './sculpt-filter-types';
import { clamp, type SculptData } from './sculpt-types';

export function applySculptMaskOperator(
  mesh: BlenderMesh,
  operator: SculptMaskOperator,
  iterations = 1,
): BlenderMesh {
  const result = cloneSculptMesh(mesh);
  const data = result.sculpt as SculptData;
  const neighbors = neighborLists(result);
  const rounds = Math.max(1, Math.min(50, Math.round(iterations)));
  for (let round = 0; round < rounds; round++) {
    const before = [...data.mask];
    data.mask = before.map((value, i) => {
      const around = neighbors[i] ?? [];
      const neighbourValues = around.map((n) => before[n] as number);
      const average =
        neighbourValues.length > 0
          ? neighbourValues.reduce((sum, v) => sum + v, 0) / neighbourValues.length
          : value;
      switch (operator) {
        case 'invert':
          return round === 0 ? 1 - value : value;
        case 'clear':
          return 0;
        case 'fill':
          return 1;
        case 'blur':
          return clamp(value + (average - value) * 0.5, 0, 1);
        case 'sharpen':
          return clamp(value + (value - average) * 0.5, 0, 1);
        case 'expand':
          return Math.max(value, ...neighbourValues, 0);
        case 'contract':
          return Math.min(value, ...neighbourValues, 1);
        default:
          return value;
      }
    });
  }
  return syncMultiresAfterEdit(result);
}
