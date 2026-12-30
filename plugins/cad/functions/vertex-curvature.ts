/** Per-vertex mean-curvature magnitude via angle deficit (radians). */
export function vertexCurvature(positions: number[], indices: number[]): number[] {
  const vertexCount = Math.floor(positions.length / 3);
  const angleSum = new Array<number>(vertexCount).fill(0);
  const cornerAngle = (at: number, p: number, q: number): number => {
    const a = [0, 1, 2].map(
      (axis) => (positions[p * 3 + axis] ?? 0) - (positions[at * 3 + axis] ?? 0),
    );
    const b = [0, 1, 2].map(
      (axis) => (positions[q * 3 + axis] ?? 0) - (positions[at * 3 + axis] ?? 0),
    );
    const la = Math.hypot(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0);
    const lb = Math.hypot(b[0] ?? 0, b[1] ?? 0, b[2] ?? 0);
    if (la === 0 || lb === 0) return 0;
    const cos =
      ((a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0)) /
      (la * lb);
    return Math.acos(Math.max(-1, Math.min(1, cos)));
  };
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0];
    if (a < vertexCount) angleSum[a] = (angleSum[a] ?? 0) + cornerAngle(a, b, c);
    if (b < vertexCount) angleSum[b] = (angleSum[b] ?? 0) + cornerAngle(b, a, c);
    if (c < vertexCount) angleSum[c] = (angleSum[c] ?? 0) + cornerAngle(c, a, b);
  }
  return angleSum.map((sum) => Math.abs(2 * Math.PI - sum));
}
