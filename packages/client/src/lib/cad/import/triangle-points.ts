export function trianglePoints(positions: number[], indices: number[], triangle: number) {
  const points: Array<[number, number, number]> = [];
  for (let corner = 0; corner < 3; corner++) {
    const vertex = (indices[triangle * 3 + corner] ?? 0) * 3;
    points.push([positions[vertex] ?? 0, positions[vertex + 1] ?? 0, positions[vertex + 2] ?? 0]);
  }
  return points as [[number, number, number], [number, number, number], [number, number, number]];
}
