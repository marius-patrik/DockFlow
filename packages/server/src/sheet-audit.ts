import {
  columnIndex,
  columnLetters,
  type SheetWorkbook,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { expandStructuredReferences } from '@dockflow/plugin-sheet/functions/sheet-tables';
import { type CellValue, SheetCalculator } from './sheet-calc';
import { FormulaError, type FormulaNode, FormulaParser } from './sheet-formula-parser';

/**
 * Formulas > Formula Auditing (slice 18, .agents/notes/requirements/sheet-audit.md):
 * trace precedents/dependents, error checking, circular-reference
 * detection, step evaluation and the Watch Window. All processing
 * server-side over the workbook model; ranges expand capped so a
 * whole-column reference cannot blow up the audit.
 */
export interface AuditCell {
  sheet: string;
  sheetId: string;
  row: number;
  col: number;
  ref: string;
  formula?: string | undefined;
  value: CellValue;
  error?: string | undefined;
  level: number;
}
export interface AuditFinding {
  sheet: string;
  ref: string;
  kind: 'error' | 'circular' | 'inconsistent' | 'numberAsText' | 'emptyReference';
  detail: string;
  formula?: string | undefined;
}
const MAX_RANGE_CELLS = 1000;
const key = (sheetId: string, row: number, col: number) => `${sheetId}:${row}:${col}`;
const refOf = (row: number, col: number) => `${columnLetters(col)}${row + 1}`;

function sheetByName(wb: SheetWorkbook, name?: string): string {
  if (!name) return wb.sheetOrder[0] ?? '';
  const id = wb.sheetOrder.find((s) => wb.sheets[s]?.name.toLowerCase() === name.toLowerCase());
  if (!id) throw new FormulaError('#REF!');
  return id;
}
export function parseAuditRef(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string },
): { sheetId: string; row: number; col: number } {
  const m = /^(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_.]*))?!?\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(
    input.ref.trim(),
  );
  if (!m) throw new FormulaError('#REF!');
  const sheetId = sheetByName(wb, input.sheetName ?? m[1]?.replace(/''/g, "'") ?? m[2]);
  return { sheetId, col: columnIndex(m[3] ?? ''), row: Number(m[4]) - 1 };
}

function parseFormula(
  wb: SheetWorkbook,
  sheetId: string,
  row: number,
  formula: string,
): FormulaNode {
  const raw = formula.startsWith('=') ? formula.slice(1) : formula;
  let src = raw;
  try {
    src = expandStructuredReferences(raw, wb, sheetId, row);
  } catch {
    throw new FormulaError('#REF!');
  }
  return new FormulaParser(src).parse();
}

/** Direct precedent cells of one formula (ranges capped, names resolved). */
export function directPrecedents(
  wb: SheetWorkbook,
  sheetId: string,
  row: number,
  formula: string,
  seenNames = new Set<string>(),
): { cells: { sheetId: string; row: number; col: number }[]; truncated: boolean } {
  const cells: { sheetId: string; row: number; col: number }[] = [];
  let truncated = false;
  const walk = (node: FormulaNode, currentSheet: string) => {
    switch (node.kind) {
      case 'ref':
        cells.push({
          sheetId: sheetByName(wb, node.sheet ?? wb.sheets[currentSheet]?.name),
          row: node.row,
          col: node.col,
        });
        break;
      case 'range': {
        const id = sheetByName(wb, node.sheet ?? wb.sheets[currentSheet]?.name);
        for (let r = node.r1; r <= node.r2 && !truncated; r++)
          for (let c = node.c1; c <= node.c2; c++) {
            if (cells.length >= MAX_RANGE_CELLS) {
              truncated = true;
              break;
            }
            cells.push({ sheetId: id, row: r, col: c });
          }
        break;
      }
      case 'name': {
        const scopeId = node.sheet ? sheetByName(wb, node.sheet) : currentSheet;
        const defined =
          wb.definedNames.find(
            (d) => d.scopeSheetId === scopeId && d.name.toLowerCase() === node.name.toLowerCase(),
          ) ??
          wb.definedNames.find(
            (d) => !d.scopeSheetId && d.name.toLowerCase() === node.name.toLowerCase(),
          );
        if (!defined) break;
        const nameKey = `${defined.scopeSheetId ?? ''}:${defined.name.toLowerCase()}`;
        if (seenNames.has(nameKey)) break;
        seenNames.add(nameKey);
        const inner = directPrecedents(
          wb,
          defined.scopeSheetId ?? currentSheet,
          row,
          defined.refersTo,
          seenNames,
        );
        cells.push(...inner.cells);
        truncated ||= inner.truncated;
        break;
      }
      case 'unary':
        walk(node.arg, currentSheet);
        break;
      case 'binary':
        walk(node.left, currentSheet);
        walk(node.right, currentSheet);
        break;
      case 'call':
        for (const arg of node.args) walk(arg, currentSheet);
        break;
      default:
        break;
    }
  };
  walk(parseFormula(wb, sheetId, row, formula), sheetId);
  const seen = new Set<string>();
  return {
    cells: cells.filter((c) => {
      const k = key(c.sheetId, c.row, c.col);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }),
    truncated,
  };
}

function auditCell(
  wb: SheetWorkbook,
  calc: SheetCalculator,
  sheetId: string,
  row: number,
  col: number,
  level: number,
): AuditCell {
  const sheet = wb.sheets[sheetId];
  const cell = sheet?.cellData[String(row)]?.[String(col)];
  let value: CellValue = null;
  let error: string | undefined;
  try {
    value = calc.cellValue(sheetId, row, col);
  } catch (e) {
    error = e instanceof FormulaError ? e.code : '#VALUE!';
  }
  return {
    sheet: sheet?.name ?? sheetId,
    sheetId,
    row,
    col,
    ref: refOf(row, col),
    ...(cell?.f ? { formula: cell.f } : {}),
    value,
    ...(error ? { error } : {}),
    level,
  };
}

export function tracePrecedents(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string; levels?: number | undefined },
) {
  const start = parseAuditRef(wb, input);
  const maxLevel = Math.min(Math.max(input.levels ?? 3, 1), 10);
  const calc = new SheetCalculator(wb);
  const out: AuditCell[] = [];
  const seen = new Set([key(start.sheetId, start.row, start.col)]);
  let frontier = [start];
  let truncated = false;
  for (let level = 1; level <= maxLevel && frontier.length; level++) {
    const next: typeof frontier = [];
    for (const cell of frontier) {
      const formula = wb.sheets[cell.sheetId]?.cellData[String(cell.row)]?.[String(cell.col)]?.f;
      if (!formula) continue;
      let direct: ReturnType<typeof directPrecedents>;
      try {
        direct = directPrecedents(wb, cell.sheetId, cell.row, formula);
      } catch {
        continue;
      }
      truncated ||= direct.truncated;
      for (const p of direct.cells) {
        const k = key(p.sheetId, p.row, p.col);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(auditCell(wb, calc, p.sheetId, p.row, p.col, level));
        next.push(p);
      }
    }
    frontier = next;
  }
  return {
    target: auditCell(wb, calc, start.sheetId, start.row, start.col, 0),
    precedents: out,
    truncated,
  };
}

export function traceDependents(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string; levels?: number | undefined },
) {
  const start = parseAuditRef(wb, input);
  const maxLevel = Math.min(Math.max(input.levels ?? 3, 1), 10);
  const calc = new SheetCalculator(wb);
  // Reverse graph over every formula cell.
  const reverse = new Map<string, { sheetId: string; row: number; col: number }[]>();
  for (const sheetId of wb.sheetOrder) {
    const sheet = wb.sheets[sheetId];
    if (!sheet) continue;
    for (const [rowKey, cols] of Object.entries(sheet.cellData))
      for (const [colKey, cell] of Object.entries(cols)) {
        if (!cell.f) continue;
        let direct: ReturnType<typeof directPrecedents>;
        try {
          direct = directPrecedents(wb, sheetId, Number(rowKey), cell.f);
        } catch {
          continue;
        }
        for (const p of direct.cells) {
          const k = key(p.sheetId, p.row, p.col);
          reverse.set(k, [
            ...(reverse.get(k) ?? []),
            { sheetId, row: Number(rowKey), col: Number(colKey) },
          ]);
        }
      }
  }
  const out: AuditCell[] = [];
  const seen = new Set([key(start.sheetId, start.row, start.col)]);
  let frontier = [start];
  for (let level = 1; level <= maxLevel && frontier.length; level++) {
    const next: typeof frontier = [];
    for (const cell of frontier)
      for (const dep of reverse.get(key(cell.sheetId, cell.row, cell.col)) ?? []) {
        const k = key(dep.sheetId, dep.row, dep.col);
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(auditCell(wb, calc, dep.sheetId, dep.row, dep.col, level));
        next.push(dep);
      }
    frontier = next;
  }
  return { target: auditCell(wb, calc, start.sheetId, start.row, start.col, 0), dependents: out };
}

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

function renderNode(node: FormulaNode): string {
  switch (node.kind) {
    case 'num':
      return String(node.value);
    case 'str':
      return `"${node.value.replace(/"/g, '""')}"`;
    case 'bool':
      return node.value ? 'TRUE' : 'FALSE';
    case 'ref':
      return `${node.sheet ? `${node.sheet}!` : ''}${refOf(node.row, node.col)}`;
    case 'range':
      return `${node.sheet ? `${node.sheet}!` : ''}${refOf(node.r1, node.c1)}:${refOf(node.r2, node.c2)}`;
    case 'name':
      return node.sheet ? `${node.sheet}!${node.name}` : node.name;
    case 'unary':
      return node.op === '%' ? `${renderNode(node.arg)}%` : `-${renderNode(node.arg)}`;
    case 'binary':
      return `(${renderNode(node.left)}${node.op}${renderNode(node.right)})`;
    case 'call':
      return `${node.name}(${node.args.map(renderNode).join(',')})`;
  }
}

export function evaluateSteps(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string },
) {
  const start = parseAuditRef(wb, input);
  const sheet = wb.sheets[start.sheetId];
  const formula = sheet?.cellData[String(start.row)]?.[String(start.col)]?.f;
  if (!formula)
    return { target: `${sheet?.name}!${refOf(start.row, start.col)}`, formula: null, steps: [] };
  const calc = new SheetCalculator(wb);
  const steps: { expression: string; value: CellValue; error?: string }[] = [];
  const seen = new Set<string>();
  const walk = (node: FormulaNode) => {
    if (node.kind === 'unary') walk(node.arg);
    else if (node.kind === 'binary') {
      walk(node.left);
      walk(node.right);
    } else if (node.kind === 'call') for (const arg of node.args) walk(arg);
    const expression = renderNode(node);
    if (seen.has(expression) || node.kind === 'num' || node.kind === 'str' || node.kind === 'bool')
      return;
    seen.add(expression);
    try {
      const values = calc.evaluateNode(node, start.sheetId);
      steps.push({
        expression,
        value: values.length === 1 ? (values[0] ?? null) : values.join(', '),
      });
    } catch (e) {
      steps.push({
        expression,
        value: null,
        error: e instanceof FormulaError ? e.code : '#VALUE!',
      });
    }
  };
  walk(parseFormula(wb, start.sheetId, start.row, formula));
  return { target: `${sheet?.name}!${refOf(start.row, start.col)}`, formula, steps };
}

export function watchRows(wb: SheetWorkbook) {
  const calc = new SheetCalculator(wb);
  return (wb.watches ?? []).map((watch) => {
    const sheet = wb.sheets[watch.sheetId];
    let row = 0;
    let col = 0;
    try {
      ({ row, col } = parseAuditRef(wb, { sheetName: sheet?.name, ref: watch.ref }));
    } catch {
      return {
        sheet: sheet?.name ?? watch.sheetId,
        ref: watch.ref,
        formula: null,
        value: null,
        error: '#REF!',
      };
    }
    const cell = auditCell(wb, calc, watch.sheetId, row, col, 0);
    return {
      sheet: cell.sheet,
      ref: cell.ref,
      formula: cell.formula ?? null,
      value: cell.value,
      ...(cell.error ? { error: cell.error } : {}),
    };
  });
}

export function addWatch(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string },
) {
  const start = parseAuditRef(wb, input);
  const watch = { sheetId: start.sheetId, ref: refOf(start.row, start.col) };
  const watches = [...(wb.watches ?? [])];
  if (!watches.some((w) => w.sheetId === watch.sheetId && w.ref === watch.ref)) watches.push(watch);
  const workbook = { ...wb, watches: watches.slice(0, 256) };
  return { workbook, watches: watchRows(workbook) };
}
export function removeWatch(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; ref: string },
) {
  const start = parseAuditRef(wb, input);
  const ref = refOf(start.row, start.col);
  const workbook = {
    ...wb,
    watches: (wb.watches ?? []).filter((w) => !(w.sheetId === start.sheetId && w.ref === ref)),
  };
  return { workbook, watches: watchRows(workbook) };
}
export function setShowFormulas(
  wb: SheetWorkbook,
  input: { sheetName?: string | undefined; show: boolean },
) {
  const sheetId = sheetByName(wb, input.sheetName);
  const sheet = wb.sheets[sheetId];
  if (!sheet) throw new FormulaError('#REF!');
  return {
    workbook: {
      ...wb,
      sheets: { ...wb.sheets, [sheetId]: { ...sheet, showFormulas: input.show } },
    },
  };
}
