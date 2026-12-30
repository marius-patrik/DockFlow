import type { Vec3 } from './surface';
import { vec } from './surface-vec';

/**
 * Silhouette split line: points where the surface normal is
 * perpendicular to the pull direction (mould parting estimate from
 * sampled points + normals).
 */
export function silhouetteSplitLine(input: {
  samples?: Array<{ point?: unknown | undefined; normal?: unknown | undefined }> | undefined;
  pullDirection?: unknown | undefined;
}) {
  const pull = vec(input.pullDirection) ?? [0, 0, 1];
  const pullLen = Math.hypot(...pull) || 1;
  const unit = pull.map((v) => v / pullLen) as Vec3;
  const samples = Array.isArray(input.samples) ? input.samples.slice(0, 4096) : [];
  const line: Vec3[] = [];
  for (const sample of samples) {
    const point = vec(sample?.point);
    const normal = vec(sample?.normal);
    if (!point || !normal) continue;
    const nLen = Math.hypot(...normal) || 1;
    const dot = (normal[0] * unit[0] + normal[1] * unit[1] + normal[2] * unit[2]) / nLen;
    if (Math.abs(dot) < 0.05) line.push(point);
  }
  return { pullDirection: unit, sampleCount: samples.length, points: line };
}
