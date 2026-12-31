import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseAuditRef } from './parse-audit-ref';
import { parseFormula } from './sheet-audit-parse-formula';
import { refOf } from './sheet-audit-ref-of';
import { type CellValue, SheetCalculator } from './sheet-calc';
import { FormulaError, type FormulaNode } from './sheet-formula-parser';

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
