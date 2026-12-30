import { columnIndex, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { directPrecedents } from './direct-precedents';
import type { AuditFinding } from './sheet-audit';
import { key } from './sheet-audit-key';
import { refOf } from './sheet-audit-ref-of';
import { SheetCalculator } from './sheet-calc';
import { FormulaError } from './sheet-formula-parser';

/** Normalise a formula to relative offsets for consistency comparison. */
function relativePattern(formula: string, row: number, col: number): string {
  return formula
    .replace(
      /\$?([A-Za-z]{1,3})\$?(\d+)/g,
      (_m, letters: string, digits: string) =>
        `R[${Number(digits) - 1 - row}]C[${columnIndex(letters) - col}]`,
    )
    .replace(/\s+/g, '')
    .toUpperCase();
}

function inconsistentFindings(
  sheetName: string,
  byColumn: Map<number, { row: number; formula: string; pattern: string }[]>,
): AuditFinding[] {
  const out: AuditFinding[] = [];
  for (const [col, entries] of byColumn) {
    if (entries.length < 4) continue;
    const counts = new Map<string, number>();
    for (const e of entries) counts.set(e.pattern, (counts.get(e.pattern) ?? 0) + 1);
    const [majority, majorityCount] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? [
      '',
      0,
    ];
    if (majorityCount < 3 || majorityCount <= entries.length / 2) continue;
    for (const e of entries)
      if (e.pattern !== majority)
        out.push({
          sheet: sheetName,
          ref: refOf(e.row, col),
          kind: 'inconsistent',
          detail: `formula differs from the column pattern (${majorityCount} of ${entries.length} agree)`,
          formula: e.formula,
        });
  }
  return out;
}

function findCircular(
  graph: Map<string, string[]>,
  label: Map<string, { sheet: string; ref: string }>,
): string[][] {
  const circular: string[][] = [];
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];
  const reported = new Set<string>();
  const visit = (node: string) => {
    state.set(node, 'visiting');
    stack.push(node);
    for (const next of graph.get(node) ?? []) {
      if (!graph.has(next)) continue;
      if (state.get(next) === 'visiting') {
        const cycle = stack.slice(stack.indexOf(next));
        const id = [...cycle].sort().join('|');
        if (!reported.has(id)) {
          reported.add(id);
          circular.push(
            cycle.map((k) => {
              const l = label.get(k);
              return l ? `${l.sheet}!${l.ref}` : k;
            }),
          );
        }
      } else if (!state.has(next)) visit(next);
    }
    stack.pop();
    state.set(node, 'done');
  };
  for (const node of graph.keys()) if (!state.has(node)) visit(node);
  return circular;
}

export function errorCheck(wb: SheetWorkbook): { findings: AuditFinding[]; circular: string[][] } {
  const findings: AuditFinding[] = [];
  const calc = new SheetCalculator(wb);
  const graph = new Map<string, string[]>();
  const label = new Map<string, { sheet: string; ref: string }>();
  for (const sheetId of wb.sheetOrder) {
    const sheet = wb.sheets[sheetId];
    if (!sheet) continue;
    // Inconsistent formula: minority pattern in a column with a clear majority.
    const byColumn = new Map<number, { row: number; formula: string; pattern: string }[]>();
    for (const [rowKey, cols] of Object.entries(sheet.cellData))
      for (const [colKey, cell] of Object.entries(cols)) {
        const row = Number(rowKey);
        const col = Number(colKey);
        const ref = refOf(row, col);
        label.set(key(sheetId, row, col), { sheet: sheet.name, ref });
        if (!cell.f) {
          if (
            typeof cell.v === 'string' &&
            cell.v.trim() !== '' &&
            !Number.isNaN(Number(cell.v)) &&
            (cell.t === 1 || cell.t === 4)
          )
            findings.push({
              sheet: sheet.name,
              ref,
              kind: 'numberAsText',
              detail: `"${cell.v}" is stored as text`,
            });
          continue;
        }
        byColumn.set(col, [
          ...(byColumn.get(col) ?? []),
          { row, formula: cell.f, pattern: relativePattern(cell.f, row, col) },
        ]);
        try {
          calc.cellValue(sheetId, row, col);
        } catch (e) {
          findings.push({
            sheet: sheet.name,
            ref,
            kind: 'error',
            detail: e instanceof FormulaError ? e.code : '#VALUE!',
            formula: cell.f,
          });
        }
        try {
          const direct = directPrecedents(wb, sheetId, row, cell.f);
          graph.set(
            key(sheetId, row, col),
            direct.cells.map((p) => key(p.sheetId, p.row, p.col)),
          );
          for (const p of direct.cells) {
            const target = wb.sheets[p.sheetId]?.cellData[String(p.row)]?.[String(p.col)];
            if (!target || (target.v == null && !target.f))
              findings.push({
                sheet: sheet.name,
                ref,
                kind: 'emptyReference',
                detail: `references empty ${wb.sheets[p.sheetId]?.name ?? p.sheetId}!${refOf(p.row, p.col)}`,
                formula: cell.f,
              });
          }
        } catch {
          findings.push({
            sheet: sheet.name,
            ref,
            kind: 'error',
            detail: '#REF!',
            formula: cell.f,
          });
        }
      }
    findings.push(...inconsistentFindings(sheet.name, byColumn));
  }
  const circular = findCircular(graph, label);
  for (const cycle of circular)
    findings.push({
      sheet: cycle[0]?.split('!')[0] ?? '',
      ref: cycle[0]?.split('!')[1] ?? '',
      kind: 'circular',
      detail: `circular reference: ${[...cycle, cycle[0]].join(' → ')}`,
    });
  return { findings, circular };
}
