import type { CadCapturedPosition, CadDesign } from '../cad-types';

/** Snapshot a component instance transform into the timeline. */
export function capturePosition(
  design: CadDesign,
  instanceId: string,
  id: string,
  name: string,
): { document: CadDesign; capture: CadCapturedPosition } {
  const instance = (design.components ?? []).find((entry) => entry.id === instanceId);
  if (!instance) throw new Error(`unknown CAD component ${instanceId}`);
  const capture: CadCapturedPosition = {
    id,
    name,
    instanceId,
    transform: structuredClone(instance.transform),
    atIndex: design.timelineMarker ?? design.features.length,
  };
  return {
    capture,
    document: {
      ...design,
      capturedPositions: [...(design.capturedPositions ?? []), capture],
    },
  };
}
