import type { CurveSample } from './evaluate-curve';
import { add } from './evaluate-curve-add';
import { framesFor } from './evaluate-curve-frames-for';
import { scale } from './evaluate-curve-scale';
import { triangulatePolygon } from './evaluate-curve-triangulate-polygon';
import { sampleSpline } from './sample-spline';
import type { BlenderCurve, BlenderMesh, Vec3 } from './scene-types';

function tubeMesh(curve: BlenderCurve): BlenderMesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const ringSegments = 4 * (Math.max(0, Math.min(32, curve.bevelResolution)) + 1);
  for (const spline of curve.splines) {
    const samples = sampleSpline(spline, curve.resolutionU);
    if (samples.length < 2) continue;
    const frames = framesFor(samples, curve.twistMethod, spline.cyclic);
    const base = vertices.length;
    samples.forEach((sample, i) => {
      const frame = frames[i] as { normal: Vec3; binormal: Vec3 };
      const radius = curve.bevelDepth * Math.max(0, sample.radius);
      for (let j = 0; j < ringSegments; j++) {
        const angle = (j / ringSegments) * Math.PI * 2;
        const offset = add(
          scale(frame.normal, Math.cos(angle) * radius),
          scale(frame.binormal, Math.sin(angle) * radius),
        );
        vertices.push(add(sample.co, offset));
      }
    });
    const ringCount = samples.length;
    const spans = spline.cyclic ? ringCount : ringCount - 1;
    for (let i = 0; i < spans; i++) {
      const a = base + i * ringSegments;
      const b = base + ((i + 1) % ringCount) * ringSegments;
      for (let j = 0; j < ringSegments; j++) {
        const jNext = (j + 1) % ringSegments;
        faces.push([a + j, a + jNext, b + jNext, b + j]);
      }
    }
    if (!spline.cyclic && curve.fillCaps) {
      const startCenter = vertices.length;
      vertices.push((samples[0] as CurveSample).co);
      const endCenter = vertices.length;
      vertices.push((samples[samples.length - 1] as CurveSample).co);
      const lastRing = base + (ringCount - 1) * ringSegments;
      for (let j = 0; j < ringSegments; j++) {
        const jNext = (j + 1) % ringSegments;
        faces.push([startCenter, base + jNext, base + j]);
        faces.push([endCenter, lastRing + j, lastRing + jNext]);
      }
    }
  }
  return { vertices, faces, shadeSmooth: true };
}

function extrudedMesh(curve: BlenderCurve): BlenderMesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  for (const spline of curve.splines) {
    if (!spline.cyclic) continue;
    const samples = sampleSpline(spline, curve.resolutionU);
    if (samples.length < 3) continue;
    const polygon = samples.map((sample) => sample.co);
    const base = vertices.length;
    const half = curve.extrudeDepth / 2;
    for (const p of polygon) vertices.push([p[0], p[1] - half, p[2]]);
    for (const p of polygon) vertices.push([p[0], p[1] + half, p[2]]);
    const count = polygon.length;
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      faces.push([base + i, base + next, base + count + next, base + count + i]);
    }
    for (const [a, b, c] of triangulatePolygon(polygon)) {
      faces.push([base + a, base + c, base + b]);
      faces.push([base + count + a, base + count + b, base + count + c]);
    }
  }
  return { vertices, faces };
}

/** Evaluated mesh for a curve: tube when bevelled, extruded profile
 * when extrude depth is set on cyclic splines, otherwise null (the
 * curve displays as a line). */
export function evaluateCurveMesh(curve: BlenderCurve): BlenderMesh | null {
  if (curve.bevelDepth > 0) {
    const mesh = tubeMesh(curve);
    return mesh.faces.length > 0 ? mesh : null;
  }
  if (curve.extrudeDepth > 0) {
    const mesh = extrudedMesh(curve);
    return mesh.faces.length > 0 ? mesh : null;
  }
  return null;
}
