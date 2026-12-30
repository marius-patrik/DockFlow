import type { CadTrimKeepSide, CadTrimSurfaceFeature, CadTrimTool } from '../cad-types';
import { cleanPolyline } from './clean-polyline';
import { type ResolvedTrim, TRIM_FACES, TRIM_KEEP_SIDES, TRIM_TOOLS, type Vec3 } from './surfaces';
import { isVec } from './surfaces-is-vec';
import { length } from './surfaces-length';
import { unit } from './surfaces-unit';

export function resolveTrim(feature: Partial<CadTrimSurfaceFeature>): ResolvedTrim {
  const warnings: string[] = [];
  const tool = TRIM_TOOLS.includes(feature.tool as CadTrimTool)
    ? (feature.tool as CadTrimTool)
    : 'plane';
  const keepSide = TRIM_KEEP_SIDES.includes(feature.keepSide as CadTrimKeepSide)
    ? (feature.keepSide as CadTrimKeepSide)
    : 'inside';
  const curve = cleanPolyline(feature.curve);
  if (tool === 'curve' && curve.length < 3) {
    warnings.push('curve trim needs a closed loop of at least three points');
  }
  if (tool === 'sketch' && !feature.sketchId) warnings.push('sketch trim needs a sketch');
  const face =
    tool === 'face' && TRIM_FACES.includes(feature.face as (typeof TRIM_FACES)[number])
      ? (feature.face as (typeof TRIM_FACES)[number])
      : null;
  if (tool === 'face' && !face) warnings.push('face trim needs a named face; using right');
  const rawNormal: Vec3 = isVec(feature.planeNormal) ? feature.planeNormal : [1, 0, 0];
  if (tool === 'plane' && length(rawNormal) <= 1e-12) {
    warnings.push('trim plane normal is zero; using +X');
  }
  return {
    tool,
    keepSide,
    curve,
    face: tool === 'face' ? (face ?? 'right') : null,
    planePoint: isVec(feature.planePoint) ? feature.planePoint : ([0, 0, 0] as Vec3),
    planeNormal: unit(rawNormal, [1, 0, 0]),
    warnings,
  };
}
