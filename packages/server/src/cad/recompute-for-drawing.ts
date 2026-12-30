import type { CadDesign, CadRecomputeResult } from '@dockflow/plugin-cad/functions/cad-types';
import { assemblyRequest } from '../assembly-request';
import { cadKernelInstalled } from '../cad-kernel-installed';
import { hasAssembly } from '../has-assembly';
import { kernel } from './kernel';
import { prepareDesign } from './prepare-design';
import { prepareDesignWithReport } from './prepare-design-with-report';

/** Full recompute for drawing projection; bbox fallback without kernel. */
export async function recomputeForDrawing(
  userId: string,
  document: CadDesign,
): Promise<{ result: CadRecomputeResult; warning: string | null }> {
  if (cadKernelInstalled() && document.features.length > 0) {
    try {
      const prepared = prepareDesignWithReport(document);
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(userId, prepared.document, prepareDesign);
        return {
          result: await kernel<CadRecomputeResult>({ op: 'assembly', instances }),
          warning: null,
        };
      }
      return {
        result: await kernel<CadRecomputeResult>({ op: 'recompute', design: prepared.document }),
        warning: null,
      };
    } catch {
      // fall through to the bounding-box drawing
    }
  }
  return {
    result: {
      mesh: { positions: [], indices: [] },
      mass: {
        volume: 0,
        area: 0,
        centroid: [0, 0, 5],
        inertia: [0, 0, 0],
        bbox: { min: [-25, -15, 0], max: [25, 15, 10] },
      },
      featureStates: [],
      referenceGeometry: [],
    },
    warning: 'kernel recompute unavailable; drawing shows the bounding box',
  };
}
