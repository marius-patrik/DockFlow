import type {
  DataModel,
  DataModelTable,
  DataModelValidation,
} from '@dockflow/plugin-sheet/functions/sheet-data-model';
import { daxReferences } from './dax-references';

function balanced(expression: string): boolean {
  const stack: string[] = [];
  const pairs: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  let inString = false;
  for (const char of expression) {
    if (char === '"') inString = !inString;
    else if (inString) continue;
    else if (char === '(' || char === '[' || char === '{') stack.push(char);
    else if (char === ')' || char === ']' || char === '}') {
      if (stack.pop() !== pairs[char]) return false;
    }
  }
  return !inString && stack.length === 0;
}

/** Validate a data model the way Manage Data Model refuses to save a
 * broken one: every problem is a named error, nothing is silently
 * repaired. Inactive relationships are allowed (Excel keeps them for
 * USERELATIONSHIP), but only one active relationship may join a pair
 * of tables and active relationships must not form a cycle. */
export function validateDataModel(model: DataModel): DataModelValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const tables = new Map<string, DataModelTable>();
  for (const table of model.tables) {
    const key = table.name.toLowerCase();
    if (!table.name) errors.push('table-name-empty');
    else if (tables.has(key)) errors.push(`duplicate-table:${table.name}`);
    else tables.set(key, table);
    const columns = new Set<string>();
    for (const column of table.columns) {
      const columnKey = column.toLowerCase();
      if (columns.has(columnKey)) errors.push(`duplicate-column:${table.name}[${column}]`);
      columns.add(columnKey);
    }
  }
  const hasBaseColumn = (tableName: string, column: string) =>
    tables
      .get(tableName.toLowerCase())
      ?.columns.some((candidate) => candidate.toLowerCase() === column.toLowerCase()) ?? false;
  // Calculated columns are referenceable columns everywhere except as
  // relationship keys, so measures and other calculated columns may
  // name them; relationship validation keeps the base-column check.
  const hasColumn = (tableName: string, column: string) =>
    hasBaseColumn(tableName, column) ||
    model.calculatedColumns.some(
      (candidate) =>
        candidate.table.toLowerCase() === tableName.toLowerCase() &&
        candidate.name.toLowerCase() === column.toLowerCase(),
    );

  validateRelationships(model, tables, hasBaseColumn, errors);
  validateMeasuresAndColumns(model, tables, hasBaseColumn, hasColumn, errors);
  for (const table of model.tables) {
    const related = model.relationships.some(
      (rel) =>
        rel.fromTable.toLowerCase() === table.name.toLowerCase() ||
        rel.toTable.toLowerCase() === table.name.toLowerCase(),
    );
    if (model.tables.length > 1 && !related) warnings.push(`unrelated-table:${table.name}`);
  }
  return { errors, warnings };
}

function validateRelationships(
  model: DataModel,
  tables: Map<string, DataModelTable>,
  hasColumn: (table: string, column: string) => boolean,
  errors: string[],
): void {
  const activePairs = new Set<string>();
  const activeEdges: Array<[string, string]> = [];
  for (const rel of model.relationships) {
    const label = `${rel.fromTable}[${rel.fromColumn}]->${rel.toTable}[${rel.toColumn}]`;
    if (!tables.has(rel.fromTable.toLowerCase())) errors.push(`unknown-table:${rel.fromTable}`);
    else if (!hasColumn(rel.fromTable, rel.fromColumn)) {
      errors.push(`unknown-column:${rel.fromTable}[${rel.fromColumn}]`);
    }
    if (!tables.has(rel.toTable.toLowerCase())) errors.push(`unknown-table:${rel.toTable}`);
    else if (!hasColumn(rel.toTable, rel.toColumn)) {
      errors.push(`unknown-column:${rel.toTable}[${rel.toColumn}]`);
    }
    if (rel.fromTable.toLowerCase() === rel.toTable.toLowerCase()) {
      errors.push(`self-relationship:${label}`);
    }
    if (rel.active) {
      const pair = [rel.fromTable.toLowerCase(), rel.toTable.toLowerCase()].sort().join('|');
      if (activePairs.has(pair)) errors.push(`multiple-active-relationships:${label}`);
      activePairs.add(pair);
      activeEdges.push([rel.fromTable.toLowerCase(), rel.toTable.toLowerCase()]);
    }
  }
  if (hasCycle(activeEdges)) errors.push('active-relationship-cycle');
}

function validateMeasuresAndColumns(
  model: DataModel,
  tables: Map<string, DataModelTable>,
  hasBaseColumn: (table: string, column: string) => boolean,
  hasColumn: (table: string, column: string) => boolean,
  errors: string[],
): void {
  const measureNames = new Set<string>();
  for (const measure of model.measures) {
    const key = measure.name.toLowerCase();
    if (!measure.name) errors.push('measure-name-empty');
    else if (measureNames.has(key)) errors.push(`duplicate-measure:${measure.name}`);
    measureNames.add(key);
    if (!tables.has(measure.table.toLowerCase())) {
      errors.push(`unknown-table:${measure.table}`);
    } else if (hasColumn(measure.table, measure.name)) {
      errors.push(`measure-name-collides-with-column:${measure.table}[${measure.name}]`);
    }
    checkExpression(measure.expression, `measure:${measure.name}`, tables, hasColumn, errors, {
      model,
      ownerTable: measure.table,
      bareColumnShorthand: false,
    });
  }
  const calculatedNames = new Set<string>();
  for (const column of model.calculatedColumns) {
    const key = `${column.table.toLowerCase()}|${column.name.toLowerCase()}`;
    if (!tables.has(column.table.toLowerCase())) {
      errors.push(`unknown-table:${column.table}`);
    } else if (hasBaseColumn(column.table, column.name) || calculatedNames.has(key)) {
      errors.push(`duplicate-column:${column.table}[${column.name}]`);
    }
    calculatedNames.add(key);
    checkExpression(
      column.expression,
      `calculated-column:${column.table}[${column.name}]`,
      tables,
      hasColumn,
      errors,
      { model, ownerTable: column.table, bareColumnShorthand: true },
    );
  }
  for (const label of calculatedColumnCycleLabels(model)) {
    errors.push(`calculated-column-cycle:${label}`);
  }
}

/** Labels (`Table[Name]`) of calculated columns that sit on a
 * reference cycle, directly or through other calculated columns
 * (including a RELATED target on another table). */
export function calculatedColumnCycleLabels(model: DataModel): string[] {
  const keyOf = (table: string, name: string) => `${table.toLowerCase()}|${name.toLowerCase()}`;
  const labels = new Map<string, string>();
  for (const column of model.calculatedColumns) {
    const key = keyOf(column.table, column.name);
    const table =
      model.tables.find((candidate) => candidate.name.toLowerCase() === column.table.toLowerCase())
        ?.name ?? column.table;
    if (!labels.has(key)) labels.set(key, `${table}[${column.name}]`);
  }
  const edges = new Map<string, string[]>();
  for (const column of model.calculatedColumns) {
    const refs = daxReferences(column.expression);
    const targets = [
      ...refs.columns.map((ref) => keyOf(ref.table, ref.column)),
      // Bare `[Name]` inside a calculated column is shorthand for a
      // column of its own table when such a column exists.
      ...refs.measures.map((name) => keyOf(column.table, name)),
    ].filter((target) => labels.has(target));
    edges.set(keyOf(column.table, column.name), targets);
  }
  return [...cycleNodes(edges)].map((key) => labels.get(key) as string);
}

/** Nodes that lie on a directed cycle in `edges`. */
function cycleNodes(edges: Map<string, string[]>): Set<string> {
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];
  const cyclic = new Set<string>();
  const visit = (node: string): void => {
    state.set(node, 'visiting');
    stack.push(node);
    for (const next of edges.get(node) ?? []) {
      if (state.get(next) === 'visiting') {
        for (const member of stack.slice(stack.indexOf(next))) cyclic.add(member);
      } else if (!state.has(next)) {
        visit(next);
      }
    }
    stack.pop();
    state.set(node, 'done');
  };
  for (const node of edges.keys()) {
    if (!state.has(node)) visit(node);
  }
  return cyclic;
}

function checkExpression(
  expression: string,
  label: string,
  tables: Map<string, DataModelTable>,
  hasColumn: (table: string, column: string) => boolean,
  errors: string[],
  context: { model: DataModel; ownerTable: string; bareColumnShorthand: boolean },
): void {
  if (!expression.trim()) {
    errors.push(`empty-expression:${label}`);
    return;
  }
  if (!balanced(expression)) errors.push(`unbalanced-expression:${label}`);
  const refs = daxReferences(expression);
  for (const ref of refs.columns) {
    if (!tables.has(ref.table.toLowerCase())) errors.push(`unknown-table:${ref.table}`);
    else if (!hasColumn(ref.table, ref.column)) {
      errors.push(`unknown-column:${ref.table}[${ref.column}]`);
    }
  }
  for (const name of refs.measures) {
    const isMeasure = context.model.measures.some(
      (measure) => measure.name.toLowerCase() === name.toLowerCase(),
    );
    const isOwnColumn = context.bareColumnShorthand && hasColumn(context.ownerTable, name);
    if (!isMeasure && !isOwnColumn) errors.push(`unknown-measure:${name}`);
  }
}

function hasCycle(edges: Array<[string, string]>): boolean {
  const graph = new Map<string, string[]>();
  for (const [from, to] of edges) graph.set(from, [...(graph.get(from) ?? []), to]);
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (node: string): boolean => {
    if (state.get(node) === 'visiting') return true;
    if (state.get(node) === 'done') return false;
    state.set(node, 'visiting');
    for (const next of graph.get(node) ?? []) {
      if (visit(next)) return true;
    }
    state.set(node, 'done');
    return false;
  };
  return [...graph.keys()].some((node) => visit(node));
}
