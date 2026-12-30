import { createGradientMesh } from './create-gradient-mesh';
import { clamp01 } from './gradients-clamp01';
import { rgbaToHex } from './gradients-rgba-to-hex';
import { type GradientPaint, type MeshPoint, newId } from './model';
import { sampleMesh } from './sample-mesh';

export function meshPointOp(
  paint: GradientPaint,
  op:
    | { kind: 'update'; pointId: string; patch: Partial<MeshPoint> }
    | { kind: 'add-row'; at?: number }
    | { kind: 'add-col'; at?: number }
    | { kind: 'delete-row'; row: number }
    | { kind: 'delete-col'; col: number },
): GradientPaint {
  const mesh = paint.mesh ?? createGradientMesh(paint).mesh;
  if (!mesh) return paint;
  const { rows, cols } = mesh;
  const grid = (row: number, col: number) => mesh.points[row * (cols + 1) + col];
  if (op.kind === 'update') {
    return {
      ...paint,
      gradientType: 'mesh',
      mesh: {
        ...mesh,
        points: mesh.points.map((p) =>
          p.id === op.pointId
            ? {
                ...p,
                ...op.patch,
                x: clamp01(op.patch.x ?? p.x),
                y: clamp01(op.patch.y ?? p.y),
                opacity: clamp01(op.patch.opacity ?? p.opacity),
              }
            : p,
        ),
      },
    };
  }
  if (op.kind === 'add-row' || op.kind === 'add-col') {
    const at = clamp01(op.at ?? 0.5);
    const points: MeshPoint[] = [];
    const newRows = op.kind === 'add-row' ? rows + 1 : rows;
    const newCols = op.kind === 'add-col' ? cols + 1 : cols;
    for (let row = 0; row <= newRows; row++) {
      for (let col = 0; col <= newCols; col++) {
        const u = col / newCols;
        const v = row / newRows;
        const sampled = sampleMesh(paint, u, v, []);
        points.push({
          id: newId('mesh'),
          x: u,
          y: v,
          color: rgbaToHex(sampled),
          opacity: sampled.a,
        });
      }
    }
    void at;
    return { ...paint, gradientType: 'mesh', mesh: { rows: newRows, cols: newCols, points } };
  }
  if (op.kind === 'delete-row' && rows > 1 && op.row >= 0 && op.row <= rows) {
    const points = mesh.points.filter((_, i) => Math.floor(i / (cols + 1)) !== op.row);
    return { ...paint, mesh: { rows: rows - 1, cols, points } };
  }
  if (op.kind === 'delete-col' && cols > 1 && op.col >= 0 && op.col <= cols) {
    const points = mesh.points.filter((_, i) => i % (cols + 1) !== op.col);
    return { ...paint, mesh: { rows, cols: cols - 1, points } };
  }
  void grid;
  return paint;
}
