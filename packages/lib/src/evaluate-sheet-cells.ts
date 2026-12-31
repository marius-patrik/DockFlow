import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

/** Embedded spreadsheet cell evaluation: numbers, =SUM/AVERAGE/MIN/MAX/
 * COUNT over A1:B2 ranges, cell refs and + - * / ( ) arithmetic. */
export function evaluateSheetCells(rows: string[][]): string[][] {
  const cellValue = (ref: string, depth: number): number => {
    const m = /^([A-Z]+)(\d+)$/.exec(ref.toUpperCase());
    if (!m || depth > 8) return 0;
    let col = 0;
    for (const ch of m[1] ?? '') col = col * 26 + (ch.charCodeAt(0) - 64);
    const raw = rows[Number(m[2]) - 1]?.[col - 1] ?? '';
    const n = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(n)) return n;
    if (raw.startsWith('=')) return evaluateFormula(raw.slice(1), depth + 1);
    return 0;
  };
  const rangeValues = (range: string, depth: number): number[] => {
    const [a = '', b] = range.split(':');
    const pa = /^([A-Z]+)(\d+)$/.exec(a.toUpperCase());
    const pb = /^([A-Z]+)(\d+)$/.exec((b ?? a ?? '').toUpperCase());
    if (!pa || !pb) return [];
    const colOf = (letters: string) => {
      let c = 0;
      for (const ch of letters) c = c * 26 + (ch.charCodeAt(0) - 64);
      return c;
    };
    const values: number[] = [];
    for (
      let r = Math.min(+(pa[2] ?? 0), +(pb[2] ?? 0));
      r <= Math.max(+(pa[2] ?? 0), +(pb[2] ?? 0));
      r++
    ) {
      for (
        let c = Math.min(colOf(pa[1] ?? ''), colOf(pb[1] ?? ''));
        c <= Math.max(colOf(pa[1] ?? ''), colOf(pb[1] ?? ''));
        c++
      ) {
        let letters = '';
        for (let n = c; n > 0; n = Math.floor((n - 1) / 26)) {
          letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
        }
        values.push(cellValue(`${letters}${r}`, depth));
      }
    }
    return values;
  };
  const evaluateFormula = (formula: string, depth: number): number => {
    let expr = formula.replace(
      /\b(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Za-z]+\d+(?::[A-Za-z]+\d+)?)\)/gi,
      (_all, fn: string, range: string) => {
        const values = rangeValues(range, depth);
        const name = fn.toUpperCase();
        const result =
          name === 'SUM'
            ? values.reduce((s, v) => s + v, 0)
            : name === 'AVERAGE'
              ? values.length
                ? values.reduce((s, v) => s + v, 0) / values.length
                : 0
              : name === 'MIN'
                ? Math.min(...values, 0)
                : name === 'MAX'
                  ? Math.max(...values, 0)
                  : values.length;
        return `(${result})`;
      },
    );
    expr = expr.replace(/\b[A-Za-z]+\d+\b/g, (ref) => `(${cellValue(ref, depth)})`);
    if (!/^[\d+\-*/().\s]+$/.test(expr)) return 0;
    try {
      const value = Function(`"use strict"; return (${expr || '0'})`)() as unknown;
      return typeof value === 'number' && Number.isFinite(value) ? value : 0;
    } catch (error) {
      ignoreCaughtError(
        'evaluate sheet cell formula',
        error,
        'an unevaluable formula cell reads as zero',
      );
      return 0;
    }
  };
  return rows.map((row) =>
    row.map((cell) => {
      if (!cell.startsWith('=')) return cell;
      const value = evaluateFormula(cell.slice(1), 0);
      return String(Math.round(value * 1e6) / 1e6);
    }),
  );
}
