import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { CadAxis, CadMoveFeature } from './cad-types';
import { PULL_AXES, type ResolvedMove } from './modify';
import { finite } from './modify-finite';
import { vec } from './modify-vec';

export function resolveMove(feature: PartialUndefined<CadMoveFeature>): ResolvedMove {
  const pointToPoint = feature.fromPoint !== undefined && feature.toPoint !== undefined;
  const from = vec(feature.fromPoint, [0, 0, 0]);
  const to = vec(feature.toPoint, [0, 0, 0]);
  return {
    translation: pointToPoint
      ? [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
      : vec(feature.translation, [0, 0, 0]),
    pointToPoint,
    rotationAxis: PULL_AXES.includes(feature.rotationAxis as CadAxis)
      ? (feature.rotationAxis as CadAxis)
      : 'z',
    rotationAngle: finite(feature.rotationAngle, 0),
    rotationPoint: vec(feature.rotationPoint, [0, 0, 0]),
    copy: feature.copy === true,
  };
}
