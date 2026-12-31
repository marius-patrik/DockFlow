import type { CurveSample } from './evaluate-curve';
import { add } from './evaluate-curve-add';
import { cross } from './evaluate-curve-cross';
import { dot } from './evaluate-curve-dot';
import { length } from './evaluate-curve-length';
import { normalize } from './evaluate-curve-normalize';
import { scale } from './evaluate-curve-scale';
import { sub } from './evaluate-curve-sub';
import type { BlenderCurve, Vec3 } from './scene-types';

/** Parallel-transport frames (minimum twist) or Z-up frames, each
 * rotated by the sample tilt around the tangent. */
export function framesFor(
  samples: CurveSample[],
  twistMethod: BlenderCurve['twistMethod'],
  cyclic: boolean,
) {
  const frames: Array<{ normal: Vec3; binormal: Vec3 }> = [];
  let normal: Vec3 = [0, 1, 0];
  const firstTangent = samples[0]?.tangent ?? [1, 0, 0];
  if (Math.abs(dot(normal, firstTangent)) > 0.9) normal = [0, 0, 1];
  normal = normalize(sub(normal, scale(firstTangent, dot(normal, firstTangent))));
  let previousTangent = firstTangent;
  for (const sample of samples) {
    const tangent = length(sample.tangent) > 1e-9 ? sample.tangent : previousTangent;
    if (twistMethod === 'zUp') {
      const up: Vec3 = Math.abs(tangent[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
      normal = normalize(sub(up, scale(tangent, dot(up, tangent))));
    } else {
      // Rotate the previous normal by the tangent change (parallel transport).
      const axis = cross(previousTangent, tangent);
      const axisLength = length(axis);
      if (axisLength > 1e-9) {
        const angle = Math.asin(Math.min(1, axisLength));
        const k = scale(axis, 1 / axisLength);
        normal = normalize(
          add(
            add(scale(normal, Math.cos(angle)), scale(cross(k, normal), Math.sin(angle))),
            scale(k, dot(k, normal) * (1 - Math.cos(angle))),
          ),
        );
      }
      normal = normalize(sub(normal, scale(tangent, dot(normal, tangent))));
      if (length(normal) < 1e-9) normal = normalize(cross(tangent, [0, 1, 0]));
    }
    let binormal = normalize(cross(tangent, normal));
    let tiltedNormal = normal;
    if (sample.tilt !== 0) {
      const cos = Math.cos(sample.tilt);
      const sin = Math.sin(sample.tilt);
      tiltedNormal = add(scale(normal, cos), scale(binormal, sin));
      binormal = add(scale(binormal, cos), scale(normal, -sin));
    }
    frames.push({ normal: tiltedNormal, binormal });
    previousTangent = tangent;
  }
  void cyclic;
  return frames;
}
