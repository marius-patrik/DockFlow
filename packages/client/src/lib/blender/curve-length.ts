import type { CurveSample } from './evaluate-curve';
import { length } from './evaluate-curve-length';
import { sub } from './evaluate-curve-sub';
import { sampleSpline } from './sample-spline';
import type { BlenderCurve } from './scene-types';

export function curveLength(curve: BlenderCurve): number {
  let total = 0;
  for (const spline of curve.splines) {
    const samples = sampleSpline(spline, curve.resolutionU);
    for (let i = 1; i < samples.length; i++) {
      total += length(sub((samples[i] as CurveSample).co, (samples[i - 1] as CurveSample).co));
    }
    if (spline.cyclic && samples.length > 1) {
      total += length(
        sub((samples[0] as CurveSample).co, (samples[samples.length - 1] as CurveSample).co),
      );
    }
  }
  return total;
}
