export function apply3mfTransform(
  point: [number, number, number],
  matrix: number[] | null,
): [number, number, number] {
  if (!matrix) return point;
  const [x, y, z] = point;
  return [
    (matrix[0] ?? 1) * x + (matrix[3] ?? 0) * y + (matrix[6] ?? 0) * z + (matrix[9] ?? 0),
    (matrix[1] ?? 0) * x + (matrix[4] ?? 1) * y + (matrix[7] ?? 0) * z + (matrix[10] ?? 0),
    (matrix[2] ?? 0) * x + (matrix[5] ?? 0) * y + (matrix[8] ?? 1) * z + (matrix[11] ?? 0),
  ];
}
