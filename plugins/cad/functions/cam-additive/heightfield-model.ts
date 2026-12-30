import type { CadCamOperation } from '../../cad-types';
import { CamSurfaceModel } from '../cam-surface';
import type { AdditiveShape } from './additive-catalogue';

export function heightfieldModel(shape: AdditiveShape): CamSurfaceModel {
  const op = {
    id: 'additive',
    name: 'additive',
    kind: 'parallel-finishing',
    toolId: '',
    geometry: { kind: 'rect', x: 0, y: 0, width: shape.sizeMm[0], height: shape.sizeMm[1] },
    depthMm: shape.sizeMm[2],
    surface: shape.surface ?? { kind: 'dome', amplitudeMm: shape.sizeMm[2], baseZMm: 0 },
  } as CadCamOperation;
  return new CamSurfaceModel(op, {
    setup: {} as never,
    stock: { min: [0, 0, 0], max: shape.sizeMm },
    machineAxes: 3,
    tool: {} as never,
    topZ: shape.sizeMm[2],
    depth: shape.sizeMm[2],
    stepover: 1,
    stepdown: 1,
    feed: 1,
    plungeFeed: 1,
    safeZ: shape.sizeMm[2] + 5,
    leave: 0,
  });
}
