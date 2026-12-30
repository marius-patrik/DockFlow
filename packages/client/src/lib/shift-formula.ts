import { columnLetters } from '@dockflow/plugin-sheet/functions/sheet-model';

/**
 * Shift relative A1 references in a formula by a row/column delta.
 * `$` anchors hold; quoted strings, sheet prefixes and function names
 * are left alone.
 */
export function shiftFormula(formula: string, rowDelta: number, columnDelta: number): string {
  if (rowDelta === 0 && columnDelta === 0) return formula;
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i] as string;
    if (ch === '"') {
      const end = formula.indexOf('"', i + 1);
      const stop = end === -1 ? formula.length : end + 1;
      out += formula.slice(i, stop);
      i = stop;
      continue;
    }
    const match = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)/.exec(formula.slice(i));
    const before = i === 0 ? '' : (formula[i - 1] as string);
    if (match && !/[A-Za-z0-9_.]/.test(before)) {
      const after = formula[i + match[0].length] ?? '';
      if (after !== '(') {
        const col = match[2] as string;
        const row = Number(match[4]);
        let colIndex = 0;
        for (const c of col.toUpperCase()) colIndex = colIndex * 26 + (c.charCodeAt(0) - 64);
        colIndex -= 1;
        const newCol = match[1] === '$' ? colIndex : colIndex + columnDelta;
        const newRow = match[3] === '$' ? row : row + rowDelta;
        out +=
          newCol < 0 || newRow < 1
            ? '#REF!'
            : `${match[1]}${columnLetters(newCol)}${match[3]}${newRow}`;
        i += match[0].length;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}
