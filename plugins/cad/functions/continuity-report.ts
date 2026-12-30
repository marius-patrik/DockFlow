import type { ContinuityReport } from './surface';
import { finite } from './surface-finite';

/** G0/G1/G2 continuity from edge gap, tangent angle, curvature delta. */
export function continuityReport(input: {
  gapMm?: number | undefined;
  angleDeg?: number | undefined;
  curvatureDelta?: number | undefined;
}): ContinuityReport {
  const gapMm = Math.abs(finite(input.gapMm, 0));
  const angleDeg = Math.abs(finite(input.angleDeg, 0));
  const curvatureDelta = Math.abs(finite(input.curvatureDelta, 0));
  const grade =
    gapMm > 0.01 ? 'broken' : angleDeg > 0.5 ? 'G0' : curvatureDelta > 0.01 ? 'G1' : 'G2';
  const verdict =
    grade === 'broken'
      ? `edge gap ${gapMm.toFixed(3)} mm exceeds stitch tolerance`
      : grade === 'G0'
        ? `positional only: ${angleDeg.toFixed(2)}° tangent break`
        : grade === 'G1'
          ? `tangent continuous, curvature delta ${curvatureDelta.toFixed(4)}`
          : 'curvature continuous';
  return { grade, gapMm, angleDeg, curvatureDelta, verdict };
}
