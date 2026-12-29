/* Sheet data-model engine (PLAN 86): the model behind Data Tools'
 * Relationships / Manage Data Model / measures surface. Pure model —
 * tables, many-to-one relationships, measures and calculated columns,
 * with named validation errors and filter-propagation paths. DAX is
 * checked for reference integrity here; evaluating it is the calc
 * engine's job, not this file's. */

export interface DataModelTable {
  name: string;
  columns: string[];
}

export type CrossFilterDirection = 'single' | 'both';

export interface DataModelRelationship {
  /** Many side of the relationship. */
  fromTable: string;
  fromColumn: string;
  /** One (lookup) side of the relationship. */
  toTable: string;
  toColumn: string;
  active: boolean;
  crossFilter: CrossFilterDirection;
}

export interface DataModelMeasure {
  name: string;
  table: string;
  expression: string;
}

export interface DataModelCalculatedColumn {
  table: string;
  name: string;
  expression: string;
}

export interface DataModel {
  tables: DataModelTable[];
  relationships: DataModelRelationship[];
  measures: DataModelMeasure[];
  calculatedColumns: DataModelCalculatedColumn[];
}

export const EMPTY_DATA_MODEL: DataModel = {
  tables: [],
  relationships: [],
  measures: [],
  calculatedColumns: [],
};

function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown, max = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/** Defensive parse of a persisted data model, in the same style as the
 * other sheet/document normalisers: unknown shapes become empty,
 * never throw. */
export function normalizeDataModel(raw: unknown): DataModel {
  const root = (raw ?? {}) as Record<string, unknown>;
  return {
    tables: arr(root.tables).map((value) => {
      const table = (value ?? {}) as Record<string, unknown>;
      return {
        name: str(table.name, 120),
        columns: arr(table.columns)
          .map((column) => str(column, 120))
          .filter(Boolean),
      };
    }),
    relationships: arr(root.relationships).map((value) => {
      const rel = (value ?? {}) as Record<string, unknown>;
      return {
        fromTable: str(rel.fromTable, 120),
        fromColumn: str(rel.fromColumn, 120),
        toTable: str(rel.toTable, 120),
        toColumn: str(rel.toColumn, 120),
        active: rel.active !== false,
        crossFilter: rel.crossFilter === 'both' ? 'both' : 'single',
      };
    }),
    measures: arr(root.measures).map((value) => {
      const measure = (value ?? {}) as Record<string, unknown>;
      return {
        name: str(measure.name, 120),
        table: str(measure.table, 120),
        expression: str(measure.expression, 4000),
      };
    }),
    calculatedColumns: arr(root.calculatedColumns).map((value) => {
      const column = (value ?? {}) as Record<string, unknown>;
      return {
        table: str(column.table, 120),
        name: str(column.name, 120),
        expression: str(column.expression, 4000),
      };
    }),
  };
}

/** Column references in a DAX expression: `Table[Column]` and
 * `'Table Name'[Column]`. Bare `[Name]` is a measure reference and is
 * returned separately so callers can check it against measures. */
export function daxReferences(expression: string): {
  columns: Array<{ table: string; column: string }>;
  measures: string[];
} {
  const columns: Array<{ table: string; column: string }> = [];
  const measures: string[] = [];
  const pattern = /(?:'([^']+)'|([A-Za-z_][\w.]*))?\s*\[([^\]]+)\]/g;
  for (const match of expression.matchAll(pattern)) {
    const table = match[1] ?? match[2];
    const name = (match[3] ?? '').trim();
    if (!name) continue;
    if (table) columns.push({ table: table.trim(), column: name });
    else measures.push(name);
  }
  return { columns, measures };
}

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

export interface DataModelValidation {
  errors: string[];
  warnings: string[];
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
  const hasColumn = (tableName: string, column: string) =>
    tables
      .get(tableName.toLowerCase())
      ?.columns.some((candidate) => candidate.toLowerCase() === column.toLowerCase()) ?? false;

  validateRelationships(model, tables, hasColumn, errors);
  validateMeasuresAndColumns(model, tables, hasColumn, errors);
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
    checkExpression(measure.expression, `measure:${measure.name}`, tables, hasColumn, errors);
  }
  for (const column of model.calculatedColumns) {
    if (!tables.has(column.table.toLowerCase())) {
      errors.push(`unknown-table:${column.table}`);
    } else if (hasColumn(column.table, column.name)) {
      errors.push(`duplicate-column:${column.table}[${column.name}]`);
    }
    checkExpression(
      column.expression,
      `calculated-column:${column.table}[${column.name}]`,
      tables,
      hasColumn,
      errors,
    );
  }
}

function checkExpression(
  expression: string,
  label: string,
  tables: Map<string, DataModelTable>,
  hasColumn: (table: string, column: string) => boolean,
  errors: string[],
): void {
  if (!expression.trim()) {
    errors.push(`empty-expression:${label}`);
    return;
  }
  if (!balanced(expression)) errors.push(`unbalanced-expression:${label}`);
  for (const ref of daxReferences(expression).columns) {
    if (!tables.has(ref.table.toLowerCase())) errors.push(`unknown-table:${ref.table}`);
    else if (!hasColumn(ref.table, ref.column)) {
      errors.push(`unknown-column:${ref.table}[${ref.column}]`);
    }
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

/** Filter-propagation path between two tables over active
 * relationships, or null when no active path joins them. Single
 * cross-filter propagates from the one side to the many side; both
 * propagates either way. Returns table names in path order. */
export function relationshipPath(
  model: DataModel,
  fromTable: string,
  toTable: string,
): string[] | null {
  const canonical = new Map(model.tables.map((table) => [table.name.toLowerCase(), table.name]));
  const start = canonical.get(fromTable.toLowerCase());
  const goal = canonical.get(toTable.toLowerCase());
  if (!start || !goal) return null;
  if (start === goal) return [start];
  const edges = new Map<string, string[]>();
  const link = (a: string, b: string) => edges.set(a, [...(edges.get(a) ?? []), b]);
  for (const rel of model.relationships) {
    if (!rel.active) continue;
    const many = canonical.get(rel.fromTable.toLowerCase());
    const one = canonical.get(rel.toTable.toLowerCase());
    if (!many || !one) continue;
    link(one, many);
    if (rel.crossFilter === 'both') link(many, one);
  }
  const queue: string[][] = [[start]];
  const seen = new Set([start]);
  while (queue.length > 0) {
    const path = queue.shift() as string[];
    const node = path[path.length - 1] as string;
    for (const next of edges.get(node) ?? []) {
      if (next === goal) return [...path, next];
      if (!seen.has(next)) {
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return null;
}
