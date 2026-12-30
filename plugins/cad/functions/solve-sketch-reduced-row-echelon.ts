import type { Row } from './solve-sketch';
import { num } from './solve-sketch-num';

/** Reduced row echelon form + pivot columns of the Jacobian. */
export function reducedRowEchelon(jac: Row[], count: number) {
  const matrix = jac.map((row) => [...row.values]);
  const pivotColumns = new Set<number>();
  let row = 0;
  for (let col = 0; col < count && row < matrix.length; col++) {
    let pivot = -1;
    let best = 1e-9;
    for (let r = row; r < matrix.length; r++) {
      if (Math.abs(num(matrix[r] ?? [], col)) > best) {
        best = Math.abs(num(matrix[r] ?? [], col));
        pivot = r;
      }
    }
    if (pivot === -1) continue;
    const pivotRow = matrix[pivot] ?? [];
    matrix[pivot] = matrix[row] ?? [];
    matrix[row] = pivotRow;
    const rowValues = matrix[row] ?? [];
    const divisor = num(rowValues, col);
    for (let k = col; k < count; k++) rowValues[k] = num(rowValues, k) / divisor;
    for (let r = 0; r < matrix.length; r++) {
      const target = matrix[r];
      if (!target || r === row || num(target, col) === 0) continue;
      const factor = num(target, col);
      for (let k = col; k < count; k++) target[k] = num(target, k) - factor * num(rowValues, k);
    }
    pivotColumns.add(col);
    row++;
  }
  return { matrix, pivotColumns };
}
