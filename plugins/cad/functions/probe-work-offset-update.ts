/**
 * Work-offset update from probed points: translation delta between
 * measured and nominal centroids plus the best-fit rotation about Z
 * (for edge/bore pairs), ready to write into the WCS offset.
 */
export function probeWorkOffsetUpdate(input: {
  nominal: Array<[number, number, number]>;
  measured: Array<[number, number, number]>;
}): {
  offsetDeltaMm: [number, number, number];
  rotationDeg: number;
  residualMm: number;
  pointCount: number;
} {
  const count = Math.min(input.nominal.length, input.measured.length);
  if (count === 0) throw new Error('probe offset needs at least one point pair');
  const centroid = (points: Array<[number, number, number]>) =>
    [0, 1, 2].map(
      (axis) => points.slice(0, count).reduce((sum, p) => sum + (p[axis] ?? 0), 0) / count,
    ) as [number, number, number];
  const nominalCentre = centroid(input.nominal);
  const measuredCentre = centroid(input.measured);
  let cross = 0;
  let dot = 0;
  for (let i = 0; i < count; i++) {
    const nx = (input.nominal[i]?.[0] ?? 0) - nominalCentre[0];
    const ny = (input.nominal[i]?.[1] ?? 0) - nominalCentre[1];
    const mx = (input.measured[i]?.[0] ?? 0) - measuredCentre[0];
    const my = (input.measured[i]?.[1] ?? 0) - measuredCentre[1];
    cross += nx * my - ny * mx;
    dot += nx * mx + ny * my;
  }
  const rotation = count > 1 ? Math.atan2(cross, dot) : 0;
  let residual = 0;
  for (let i = 0; i < count; i++) {
    const nx = (input.nominal[i]?.[0] ?? 0) - nominalCentre[0];
    const ny = (input.nominal[i]?.[1] ?? 0) - nominalCentre[1];
    const rx = nx * Math.cos(rotation) - ny * Math.sin(rotation) + measuredCentre[0];
    const ry = nx * Math.sin(rotation) + ny * Math.cos(rotation) + measuredCentre[1];
    residual = Math.max(
      residual,
      Math.hypot(rx - (input.measured[i]?.[0] ?? 0), ry - (input.measured[i]?.[1] ?? 0)),
    );
  }
  return {
    offsetDeltaMm: [
      measuredCentre[0] - nominalCentre[0],
      measuredCentre[1] - nominalCentre[1],
      measuredCentre[2] - nominalCentre[2],
    ],
    rotationDeg: (rotation * 180) / Math.PI,
    residualMm: residual,
    pointCount: count,
  };
}
