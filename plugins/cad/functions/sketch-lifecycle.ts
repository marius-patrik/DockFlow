import type { CadDesign, CadSketchFeature, CadSketchHost } from '../cad-types';
import type { SketchLifecycleOp } from './sketch-planes';

const planeOfHost = (host: CadSketchHost): 'XY' | 'XZ' | 'YZ' =>
  host.kind === 'origin' ? host.plane : 'XY';

/**
 * Sketch lifecycle over a design (create on any host, rename,
 * redefine host with geometry following, orientation, visibility,
 * auto-hide sketches a solid feature consumes). Returns a new
 * design; unknown sketch ids are a no-op copy.
 */
export function sketchLifecycle(design: CadDesign, action: SketchLifecycleOp): CadDesign {
  if (action.op === 'create') {
    const sketch: CadSketchFeature = {
      id: action.id,
      kind: 'sketch',
      name: action.name.trim() || 'Sketch',
      plane: planeOfHost(action.host),
      host: action.host,
      ...(action.host.kind === 'construction' ? { planeId: action.host.planeId } : {}),
      ...(action.componentId ? { componentId: action.componentId } : {}),
      visible: true,
      entities: [],
    };
    return { ...design, features: [...design.features, sketch] };
  }
  if (action.op === 'auto-hide-consumed') {
    const consumed = new Set<string>();
    for (const f of design.features) {
      if ('sketchId' in f && typeof f.sketchId === 'string') consumed.add(f.sketchId);
      if (f.kind === 'loft' || f.kind === 'surfaceLoft')
        for (const s of f.sections) consumed.add(s.sketchId);
    }
    return {
      ...design,
      features: design.features.map((f) =>
        f.kind === 'sketch' && consumed.has(f.id) ? { ...f, visible: false } : f,
      ),
    };
  }
  return {
    ...design,
    features: design.features.map((f) => {
      if (f.kind !== 'sketch' || f.id !== action.sketchId) return f;
      switch (action.op) {
        case 'rename':
          return { ...f, name: action.name.trim() || f.name };
        case 'redefine-host': {
          const { planeId: _dropped, ...rest } = f;
          return {
            ...rest,
            plane: planeOfHost(action.host),
            host: action.host,
            ...(action.host.kind === 'construction' ? { planeId: action.host.planeId } : {}),
          };
        }
        case 'orientation':
          return {
            ...f,
            orientation: {
              ...(action.flipNormal === undefined ? {} : { flipNormal: action.flipNormal }),
              ...(action.swapAxes === undefined ? {} : { swapAxes: action.swapAxes }),
            },
          };
        case 'visibility':
          return { ...f, visible: action.visible };
        default:
          return f;
      }
    }),
  };
}
