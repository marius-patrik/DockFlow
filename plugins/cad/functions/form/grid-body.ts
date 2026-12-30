import type { CadFormBody } from '../../cad-types';
import type { Vec3 } from './form-types';
import { weldCoincident } from './weld-coincident';

export function gridBody(
  rows: number,
  cols: number,
  point: (row: number, col: number) => Vec3,
  wrapCols = false,
  wrapRows = false,
): CadFormBody {
  const vertices: Vec3[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) vertices.push(point(r, c));
  const faces: number[][] = [];
  const rowCount = wrapRows ? rows : rows - 1;
  const colCount = wrapCols ? cols : cols - 1;
  for (let r = 0; r < rowCount; r++) {
    for (let c = 0; c < colCount; c++) {
      const r2 = (r + 1) % rows;
      const c2 = (c + 1) % cols;
      faces.push([r * cols + c, r * cols + c2, r2 * cols + c2, r2 * cols + c]);
    }
  }
  return weldCoincident({ vertices, faces, creases: [], symmetry: null, displayMode: 'smoothBox' });
}
