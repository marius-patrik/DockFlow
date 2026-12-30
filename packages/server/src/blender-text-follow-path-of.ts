import { sampleSpline } from '@dockflow/plugin-3d/functions/sample-spline';
import type {
  BlenderSceneDocument,
  BlenderText,
  Vec3,
} from '@dockflow/client/lib/blender/scene-types';

export function followPathOf(
  document: BlenderSceneDocument,
  text: BlenderText,
): Vec3[] | undefined {
  if (!text.followCurveId) return undefined;
  const curveObject = document.objects.find((object) => object.id === text.followCurveId);
  if (!curveObject?.curve) return undefined;
  const spline = curveObject.curve.splines[0];
  if (!spline) return undefined;
  const samples = sampleSpline(spline, Math.max(12, curveObject.curve.resolutionU));
  if (samples.length < 2) return undefined;
  // Curve-local samples offset by the curve object's position (the
  // common case; full parent/constraint evaluation is slice-3 scope).
  const [ox, oy, oz] = curveObject.transform.position;
  return samples.map((sample) => [sample.co[0] + ox, sample.co[1] + oy, sample.co[2] + oz]);
}
