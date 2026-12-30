import { columnLetters } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Shift relative refs in a formula by row/col offsets (CF expression rules). */
export function shiftFormula(formula: string, dRow: number, dCol: number): string {
  return formula.replace(/(\$?)([A-Za-z]{1,3})(\$?)(\d+)/g, (m, dc, letters, dr, row) => {
    let col = 0;
    for (const ch of letters.toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
    col -= 1;
    if (!dc) col += dCol;
    let r = Number(row) - 1;
    if (!dr) r += dRow;
    if (col < 0 || r < 0) return '#REF!';
    return `${dc}${columnLetters(col)}${dr}${r + 1}`;
  });
}
