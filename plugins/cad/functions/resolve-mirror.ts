import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type { CadMirrorFeature, CadPatternTargetType } from './cad-types';
import {
  FACE_NORMALS,
  MIRROR_FACES,
  ORIGIN_NORMALS,
  type ResolvedMirror,
  TARGET_TYPES,
} from './patterns';
import { finite } from './patterns-finite';
import { length } from './patterns-length';
import { scale } from './patterns-scale';
import { unit } from './patterns-unit';
import { vec } from './patterns-vec';

/** Effective mirror plane; face planes resolve their point in the kernel (bbox). */
export function resolveMirror(
  feature: PartialUndefined<CadMirrorFeature> & { plane?: string | undefined },
): ResolvedMirror {
  const warnings: string[] = [];
  const targetType = TARGET_TYPES.includes(feature.targetType as CadPatternTargetType)
    ? (feature.targetType as CadPatternTargetType)
    : 'body';
  if (feature.planeNormal !== undefined || feature.planePoint !== undefined) {
    const raw = vec(feature.planeNormal, [0, 0, 0]);
    if (length(raw) <= 1e-12) warnings.push('mirror plane normal is zero; using +Z');
    if (feature.face) warnings.push('arbitrary plane wins over face selection');
    return {
      source: 'arbitrary',
      planePoint: vec(feature.planePoint, [0, 0, 0]),
      planeNormal: unit(raw, [0, 0, 1]),
      face: null,
      targetType,
      warnings,
    };
  }
  if (feature.face && MIRROR_FACES.includes(feature.face)) {
    return {
      source: 'face',
      planePoint: null,
      planeNormal: FACE_NORMALS[feature.face],
      face: feature.face,
      targetType,
      warnings,
    };
  }
  const normal = ORIGIN_NORMALS[feature.plane ?? 'YZ'] ?? [1, 0, 0];
  const offset = finite(feature.offset, 0);
  return {
    source: 'origin',
    planePoint: scale(normal, offset),
    planeNormal: normal,
    face: null,
    targetType,
    warnings,
  };
}
