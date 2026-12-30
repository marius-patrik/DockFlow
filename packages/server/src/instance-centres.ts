import type { CadRecomputeResult } from '@dockflow/client/lib/cad-types';

/** Instance centres from a recompute assembly result. */
export function instanceCentres(result: CadRecomputeResult) {
  return (result.assembly?.instances ?? []).map((instance) => ({
    instanceId: instance.instanceId,
    centre: instance.mass.centroid as [number, number, number],
  }));
}
