/* Sheet data-model engine (PLAN 86): the model behind Data Tools'
 * Relationships / Manage Data Model / measures surface. Pure model —
 * tables, many-to-one relationships, measures and calculated columns,
 * with named validation errors and filter-propagation paths. DAX is
 * checked for reference integrity and evaluated by `evaluateDax`
 * below; calculated columns are materialised row-by-row by
 * `materializeCalculatedColumns`; CUBE calls are parsed by
 * `parseCubeCall`. */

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
function calculatedColumnCycleLabels(model: DataModel): string[] {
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

/* ------------------------------------------------------------------ */
/* DAX evaluation + CUBE parsing (PLAN 86, calc half).                */
/*                                                                    */
/* `evaluateDax` evaluates the measure subset Data Tools needs over  */
/* in-memory table rows: aggregations (SUM/AVERAGE/MIN/MAX/COUNT/    */
/* COUNTA/DISTINCTCOUNT/COUNTROWS), DIVIDE, IF, CALCULATE with       */
/* column filters and ALL, measure references (cycle-refused) and    */
/* arithmetic. Filter context propagates from the one side of an     */
/* active relationship to the many side (both ways when the          */
/* relationship is bidirectional), matching `relationshipPath`.      */
/* Anything outside the subset is a named error, never a guess.      */
/* ------------------------------------------------------------------ */

export type DaxValue = number | string | boolean | null;

/** Table name -> rows; row keys are column names. */
export type DataModelData = Record<string, Array<Record<string, DaxValue>>>;

export interface DaxFilter {
  table: string;
  column: string;
  op: '=' | '<>' | '>' | '>=' | '<' | '<=';
  value: DaxValue;
}

export interface DaxResult {
  value: DaxValue;
  error: string | null;
}

type DaxNode =
  | { kind: 'literal'; value: DaxValue }
  | { kind: 'measure'; name: string }
  | { kind: 'column'; table: string; column: string }
  | { kind: 'table'; table: string }
  | { kind: 'call'; name: string; args: DaxNode[] }
  | { kind: 'binary'; op: string; left: DaxNode; right: DaxNode }
  | { kind: 'negate'; node: DaxNode };

class DaxError extends Error {}

function tokenizeDax(expression: string): string[] {
  const tokens: string[] = [];
  let index = 0;
  while (index < expression.length) {
    const char = expression[index] as string;
    if (/\s/.test(char)) {
      index += 1;
    } else if (char === '"') {
      let end = index + 1;
      let value = '';
      while (end < expression.length) {
        if (expression[end] === '"') {
          if (expression[end + 1] === '"') {
            value += '"';
            end += 2;
          } else break;
        } else {
          value += expression[end];
          end += 1;
        }
      }
      if (end >= expression.length) throw new DaxError('dax-parse:unterminated-string');
      tokens.push(`"${value}"`);
      index = end + 1;
    } else if (char === "'") {
      const end = expression.indexOf("'", index + 1);
      if (end < 0) throw new DaxError('dax-parse:unterminated-table-name');
      tokens.push(expression.slice(index, end + 1));
      index = end + 1;
    } else if (char === '[') {
      const end = expression.indexOf(']', index + 1);
      if (end < 0) throw new DaxError('dax-parse:unterminated-bracket');
      tokens.push(expression.slice(index, end + 1));
      index = end + 1;
    } else if (/[0-9.]/.test(char)) {
      const match = /^\d+(?:\.\d+)?|^\.\d+/.exec(expression.slice(index));
      if (!match) throw new DaxError(`dax-parse:bad-number:${char}`);
      tokens.push(match[0]);
      index += match[0].length;
    } else if (/[A-Za-z_]/.test(char)) {
      const match = /^[A-Za-z_][\w.]*/.exec(expression.slice(index)) as RegExpExecArray;
      tokens.push(match[0]);
      index += match[0].length;
    } else if (
      expression.startsWith('<>', index) ||
      expression.startsWith('>=', index) ||
      expression.startsWith('<=', index) ||
      expression.startsWith('&&', index) ||
      expression.startsWith('||', index)
    ) {
      tokens.push(expression.slice(index, index + 2));
      index += 2;
    } else if ('(),+-*/=<>&'.includes(char)) {
      tokens.push(char);
      index += 1;
    } else {
      throw new DaxError(`dax-parse:unexpected:${char}`);
    }
  }
  return tokens;
}

function parseDax(expression: string): DaxNode {
  const tokens = tokenizeDax(expression);
  let pos = 0;
  const peek = (): string | undefined => tokens[pos];
  const next = (): string => {
    const token = tokens[pos];
    if (token === undefined) throw new DaxError('dax-parse:unexpected-end');
    pos += 1;
    return token;
  };
  const expect = (token: string): void => {
    if (next() !== token) throw new DaxError(`dax-parse:expected:${token}`);
  };

  // DAX precedence, loosest first: ||, &&, comparison, + - & , * /.
  const parseOr = (): DaxNode => {
    let node = parseAnd();
    while (peek() === '||') {
      next();
      node = { kind: 'binary', op: '||', left: node, right: parseAnd() };
    }
    return node;
  };
  const parseAnd = (): DaxNode => {
    let node = parseComparison();
    while (peek() === '&&') {
      next();
      node = { kind: 'binary', op: '&&', left: node, right: parseComparison() };
    }
    return node;
  };
  const parseComparison = (): DaxNode => {
    const left = parseAdditive();
    const op = peek();
    if (op && ['=', '<>', '>', '>=', '<', '<='].includes(op)) {
      next();
      return { kind: 'binary', op, left, right: parseAdditive() };
    }
    return left;
  };
  const parseAdditive = (): DaxNode => {
    let node = parseMultiplicative();
    while (peek() === '+' || peek() === '-' || peek() === '&') {
      const op = next();
      node = { kind: 'binary', op, left: node, right: parseMultiplicative() };
    }
    return node;
  };
  const parseMultiplicative = (): DaxNode => {
    let node = parseUnary();
    while (peek() === '*' || peek() === '/') {
      const op = next();
      node = { kind: 'binary', op, left: node, right: parseUnary() };
    }
    return node;
  };
  const parseUnary = (): DaxNode => {
    if (peek() === '-') {
      next();
      return { kind: 'negate', node: parseUnary() };
    }
    return parsePrimary();
  };
  const parsePrimary = (): DaxNode => {
    const token = next();
    if (token === '(') {
      const node = parseOr();
      expect(')');
      return node;
    }
    if (token.startsWith('"')) return { kind: 'literal', value: token.slice(1, -1) };
    if (/^[\d.]/.test(token)) return { kind: 'literal', value: Number(token) };
    if (token.startsWith('[')) return { kind: 'measure', name: token.slice(1, -1).trim() };
    const name = token.startsWith("'") ? token.slice(1, -1) : token;
    if (/^true$/i.test(name)) return { kind: 'literal', value: true };
    if (/^false$/i.test(name)) return { kind: 'literal', value: false };
    if (peek()?.startsWith('[')) {
      const column = (next() as string).slice(1, -1).trim();
      return { kind: 'column', table: name, column };
    }
    if (peek() === '(') {
      next();
      const args: DaxNode[] = [];
      if (peek() !== ')') {
        args.push(parseOr());
        while (peek() === ',') {
          next();
          args.push(parseOr());
        }
      }
      expect(')');
      return { kind: 'call', name: name.toUpperCase(), args };
    }
    return { kind: 'table', table: name };
  };

  const node = parseOr();
  if (pos !== tokens.length) throw new DaxError(`dax-parse:trailing:${tokens[pos]}`);
  return node;
}

interface DaxContext {
  model: DataModel;
  data: DataModelData;
  filters: DaxFilter[];
  evaluating: Set<string>;
}

function canonicalTableName(model: DataModel, table: string): string | null {
  return (
    model.tables.find((candidate) => candidate.name.toLowerCase() === table.toLowerCase())?.name ??
    null
  );
}

function canonicalTable(ctx: DaxContext, table: string): string {
  const found = canonicalTableName(ctx.model, table);
  if (!found) throw new DaxError(`unknown-table:${table}`);
  return found;
}

/** Base or calculated column declared on a table (case-insensitive). */
function isDeclaredColumn(model: DataModel, table: string, column: string): boolean {
  const base =
    model.tables
      .find((candidate) => candidate.name.toLowerCase() === table.toLowerCase())
      ?.columns.some((candidate) => candidate.toLowerCase() === column.toLowerCase()) ?? false;
  return (
    base ||
    model.calculatedColumns.some(
      (candidate) =>
        candidate.table.toLowerCase() === table.toLowerCase() &&
        candidate.name.toLowerCase() === column.toLowerCase(),
    )
  );
}

/** Rows for a table name, matching the data key case-insensitively. */
function dataRows(data: DataModelData, table: string): Array<Record<string, DaxValue>> {
  return (
    data[table] ??
    Object.entries(data).find(([name]) => name.toLowerCase() === table.toLowerCase())?.[1] ??
    []
  );
}

/** Cell value by column name, matching the row key case-insensitively;
 * a missing key is blank. */
function rowValue(row: Record<string, DaxValue>, column: string): DaxValue {
  if (column in row) return row[column] ?? null;
  const key = Object.keys(row).find(
    (candidate) => candidate.toLowerCase() === column.toLowerCase(),
  );
  return key ? (row[key] ?? null) : null;
}

function rowsFor(ctx: DaxContext, table: string): Array<Record<string, DaxValue>> {
  const canonical = canonicalTable(ctx, table);
  return dataRows(ctx.data, canonical).filter((row) =>
    ctx.filters.every((filter) => rowPassesFilter(ctx, canonical, row, filter)),
  );
}

function compareDax(left: DaxValue, op: string, right: DaxValue): boolean {
  if (left === null || right === null)
    return op === '<>' ? left !== right : left === right && op === '=';
  const a = typeof left === 'string' ? left.toLowerCase() : left;
  const b = typeof right === 'string' ? right.toLowerCase() : right;
  switch (op) {
    case '=':
      return a === b;
    case '<>':
      return a !== b;
    case '>':
      return (a as number) > (b as number);
    case '>=':
      return (a as number) >= (b as number);
    case '<':
      return (a as number) < (b as number);
    case '<=':
      return (a as number) <= (b as number);
    default:
      throw new DaxError(`unknown-operator:${op}`);
  }
}

/** A filter passes a row directly, or by propagation: the row's table
 * is the many side of an active relationship to the filtered table
 * (lookup by key), or the one side of a bidirectional relationship
 * to it (some related many row must match). Unrelated tables are
 * unfiltered by it, as in DAX. */
function rowPassesFilter(
  ctx: DaxContext,
  table: string,
  row: Record<string, DaxValue>,
  filter: DaxFilter,
): boolean {
  if (filter.table.toLowerCase() === table.toLowerCase()) {
    return compareDax(rowValue(row, filter.column), filter.op, filter.value);
  }
  for (const rel of ctx.model.relationships) {
    if (!rel.active) continue;
    if (
      rel.fromTable.toLowerCase() === table.toLowerCase() &&
      rel.toTable.toLowerCase() === filter.table.toLowerCase()
    ) {
      const lookup = dataRows(ctx.data, rel.toTable).find(
        (candidate) => rowValue(candidate, rel.toColumn) === rowValue(row, rel.fromColumn),
      );
      return lookup ? compareDax(rowValue(lookup, filter.column), filter.op, filter.value) : false;
    }
    if (
      rel.crossFilter === 'both' &&
      rel.toTable.toLowerCase() === table.toLowerCase() &&
      rel.fromTable.toLowerCase() === filter.table.toLowerCase()
    ) {
      return dataRows(ctx.data, rel.fromTable).some(
        (candidate) =>
          rowValue(candidate, rel.fromColumn) === rowValue(row, rel.toColumn) &&
          compareDax(rowValue(candidate, filter.column), filter.op, filter.value),
      );
    }
  }
  return true;
}

function columnValues(ctx: DaxContext, node: DaxNode): DaxValue[] {
  if (node.kind !== 'column') throw new DaxError('dax-argument:expected-column');
  const table = canonicalTable(ctx, node.table);
  if (!isDeclaredColumn(ctx.model, table, node.column)) {
    throw new DaxError(`unknown-column:${node.table}[${node.column}]`);
  }
  return rowsFor(ctx, table).map((row) => rowValue(row, node.column));
}

function aggregate(ctx: DaxContext, name: string, arg: DaxNode | undefined): DaxValue {
  if (!arg) throw new DaxError(`dax-argument:${name}`);
  if (name === 'COUNTROWS') {
    if (arg.kind !== 'table') throw new DaxError('dax-argument:COUNTROWS-expected-table');
    return rowsFor(ctx, arg.table).length;
  }
  const values = columnValues(ctx, arg);
  const numbers = values.filter((value): value is number => typeof value === 'number');
  switch (name) {
    case 'SUM':
      return numbers.length > 0 ? numbers.reduce((sum, value) => sum + value, 0) : null;
    case 'AVERAGE':
      return numbers.length > 0
        ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length
        : null;
    case 'MIN':
      return numbers.length > 0 ? Math.min(...numbers) : null;
    case 'MAX':
      return numbers.length > 0 ? Math.max(...numbers) : null;
    case 'COUNT':
      return numbers.length;
    case 'COUNTA':
      return values.filter((value) => value !== null && value !== '').length;
    case 'DISTINCTCOUNT':
      return new Set(values.filter((value) => value !== null).map(String)).size;
    default:
      throw new DaxError(`unknown-function:${name}`);
  }
}

/** Binary operator semantics shared by measure and row context.
 * Blank propagates through arithmetic (this engine's subset rule);
 * `&` concatenates with blank as empty text; division by zero is
 * blank, matching DIVIDE without an alternate result. */
function applyBinary(op: string, left: DaxValue, right: DaxValue): DaxValue {
  if (['=', '<>', '>', '>=', '<', '<='].includes(op)) return compareDax(left, op, right);
  if (op === '&') {
    const text = (value: DaxValue) => (value === null ? '' : String(value));
    return text(left) + text(right);
  }
  if (typeof left !== 'number' || typeof right !== 'number') return null;
  switch (op) {
    case '+':
      return left + right;
    case '-':
      return left - right;
    case '*':
      return left * right;
    case '/':
      return right === 0 ? null : left / right;
    default:
      throw new DaxError(`unknown-operator:${op}`);
  }
}

const SCALAR_FUNCTIONS = [
  'IF',
  'DIVIDE',
  'BLANK',
  'ISBLANK',
  'ABS',
  'ROUND',
  'AND',
  'OR',
  'NOT',
] as const;

/** Scalar DAX functions, evaluated through the caller's context so
 * measure and row context share them. Returns undefined when `name`
 * is not a scalar function; IF/DIVIDE/AND/OR stay lazy. */
function evaluateScalarCall(
  name: string,
  args: DaxNode[],
  evaluateArg: (node: DaxNode) => DaxValue,
): DaxValue | undefined {
  switch (name) {
    case 'IF': {
      if (args.length < 2 || args.length > 3) throw new DaxError('dax-argument:IF');
      return evaluateArg(args[0] as DaxNode) === true
        ? evaluateArg(args[1] as DaxNode)
        : args[2]
          ? evaluateArg(args[2])
          : null;
    }
    case 'DIVIDE': {
      if (args.length < 2 || args.length > 3) throw new DaxError('dax-argument:DIVIDE');
      const numerator = evaluateArg(args[0] as DaxNode);
      const denominator = evaluateArg(args[1] as DaxNode);
      if (typeof numerator !== 'number' || typeof denominator !== 'number' || denominator === 0) {
        return args[2] ? evaluateArg(args[2]) : null;
      }
      return numerator / denominator;
    }
    case 'BLANK': {
      if (args.length !== 0) throw new DaxError('dax-argument:BLANK');
      return null;
    }
    case 'ISBLANK': {
      if (args.length !== 1) throw new DaxError('dax-argument:ISBLANK');
      return evaluateArg(args[0] as DaxNode) === null;
    }
    case 'ABS': {
      if (args.length !== 1) throw new DaxError('dax-argument:ABS');
      const value = evaluateArg(args[0] as DaxNode);
      return typeof value === 'number' ? Math.abs(value) : null;
    }
    case 'ROUND': {
      if (args.length < 1 || args.length > 2) throw new DaxError('dax-argument:ROUND');
      const value = evaluateArg(args[0] as DaxNode);
      const digits = args[1] ? evaluateArg(args[1]) : 0;
      if (typeof value !== 'number' || typeof digits !== 'number') return null;
      const factor = 10 ** Math.trunc(digits);
      // DAX rounds half away from zero.
      return (Math.sign(value) * Math.round(Math.abs(value) * factor)) / factor;
    }
    case 'AND': {
      if (args.length < 2) throw new DaxError('dax-argument:AND');
      return args.every((arg) => evaluateArg(arg) === true);
    }
    case 'OR': {
      if (args.length < 2) throw new DaxError('dax-argument:OR');
      return args.some((arg) => evaluateArg(arg) === true);
    }
    case 'NOT': {
      if (args.length !== 1) throw new DaxError('dax-argument:NOT');
      return evaluateArg(args[0] as DaxNode) !== true;
    }
    default:
      return undefined;
  }
}

function evaluateNode(ctx: DaxContext, node: DaxNode): DaxValue {
  switch (node.kind) {
    case 'literal':
      return node.value;
    case 'measure': {
      const measure = ctx.model.measures.find(
        (candidate) => candidate.name.toLowerCase() === node.name.toLowerCase(),
      );
      if (!measure) throw new DaxError(`unknown-measure:${node.name}`);
      const key = measure.name.toLowerCase();
      if (ctx.evaluating.has(key)) throw new DaxError(`measure-cycle:${measure.name}`);
      ctx.evaluating.add(key);
      try {
        return evaluateNode(ctx, parseDax(measure.expression));
      } finally {
        ctx.evaluating.delete(key);
      }
    }
    case 'column':
      throw new DaxError(`column-outside-aggregation:${node.table}[${node.column}]`);
    case 'table':
      throw new DaxError(`table-outside-aggregation:${node.table}`);
    case 'negate': {
      const value = evaluateNode(ctx, node.node);
      return typeof value === 'number' ? -value : null;
    }
    case 'binary': {
      if (node.op === '&&') {
        return evaluateNode(ctx, node.left) === true && evaluateNode(ctx, node.right) === true;
      }
      if (node.op === '||') {
        return evaluateNode(ctx, node.left) === true || evaluateNode(ctx, node.right) === true;
      }
      return applyBinary(node.op, evaluateNode(ctx, node.left), evaluateNode(ctx, node.right));
    }
    case 'call':
      return evaluateCall(ctx, node);
  }
}

function evaluateCall(ctx: DaxContext, node: Extract<DaxNode, { kind: 'call' }>): DaxValue {
  const { name, args } = node;
  if (
    ['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTA', 'DISTINCTCOUNT', 'COUNTROWS'].includes(name)
  ) {
    if (args.length !== 1) throw new DaxError(`dax-argument:${name}`);
    return aggregate(ctx, name, args[0]);
  }
  const scalar = evaluateScalarCall(name, args, (arg) => evaluateNode(ctx, arg));
  if (scalar !== undefined) return scalar;
  switch (name) {
    case 'CALCULATE': {
      if (args.length < 1) throw new DaxError('dax-argument:CALCULATE');
      let filters = [...ctx.filters];
      for (const arg of args.slice(1)) {
        if (arg.kind === 'call' && arg.name === 'ALL') {
          const target = arg.args[0];
          if (!target || arg.args.length !== 1) throw new DaxError('dax-argument:ALL');
          if (target.kind === 'table') {
            filters = filters.filter(
              (filter) => filter.table.toLowerCase() !== target.table.toLowerCase(),
            );
          } else if (target.kind === 'column') {
            filters = filters.filter(
              (filter) =>
                !(
                  filter.table.toLowerCase() === target.table.toLowerCase() &&
                  filter.column.toLowerCase() === target.column.toLowerCase()
                ),
            );
          } else {
            throw new DaxError('dax-argument:ALL');
          }
        } else if (
          arg.kind === 'binary' &&
          arg.left.kind === 'column' &&
          ['=', '<>', '>', '>=', '<', '<='].includes(arg.op)
        ) {
          const table = canonicalTable(ctx, arg.left.table);
          if (!isDeclaredColumn(ctx.model, table, arg.left.column)) {
            throw new DaxError(`unknown-column:${arg.left.table}[${arg.left.column}]`);
          }
          const value = evaluateNode(ctx, arg.right);
          const filter: DaxFilter = {
            table,
            column: arg.left.column,
            op: arg.op as DaxFilter['op'],
            value,
          };
          filters = [
            ...filters.filter(
              (existing) =>
                !(
                  existing.table.toLowerCase() === filter.table.toLowerCase() &&
                  existing.column.toLowerCase() === filter.column.toLowerCase()
                ),
            ),
            filter,
          ];
        } else {
          throw new DaxError('dax-argument:CALCULATE-filter');
        }
      }
      return evaluateNode({ ...ctx, filters }, args[0] as DaxNode);
    }
    default:
      throw new DaxError(`unknown-function:${name}`);
  }
}

/* ------------------------------------------------------------------ */
/* Calculated-column materialisation (PLAN 86, Data Tools).          */
/*                                                                    */
/* A calculated column is evaluated once per row of its table (row   */
/* context): own-table columns (bare `[Name]` shorthand included),   */
/* scalar functions, arithmetic/comparison/concatenation/logic, and  */
/* RELATED(Table[Column]) along the active many-to-one relationship. */
/* Aggregations, CALCULATE and measure references (context           */
/* transition) are outside this subset and refuse by name. Columns   */
/* materialise in dependency order — a column may reference another  */
/* calculated column, on its own table or through RELATED — and a    */
/* reference cycle refuses every column on it.                        */
/* ------------------------------------------------------------------ */

export interface MaterializedDataModel {
  /** Copy of the input data with calculated columns written in;
   * the input rows are never mutated. A column that refuses is
   * absent from its rows and named in `errors`. */
  data: DataModelData;
  errors: string[];
}

interface RowContext {
  model: DataModel;
  data: DataModelData;
  /** Canonical name of the table whose row is being evaluated. */
  table: string;
  row: Record<string, DaxValue>;
}

const AGGREGATE_FUNCTIONS = [
  'SUM',
  'AVERAGE',
  'MIN',
  'MAX',
  'COUNT',
  'COUNTA',
  'DISTINCTCOUNT',
  'COUNTROWS',
  'CALCULATE',
  'ALL',
];

function relatedRelationship(
  model: DataModel,
  fromTable: string,
  toTable: string,
): DataModelRelationship {
  const rel = model.relationships.find(
    (candidate) =>
      candidate.active &&
      candidate.fromTable.toLowerCase() === fromTable.toLowerCase() &&
      candidate.toTable.toLowerCase() === toTable.toLowerCase(),
  );
  if (!rel) throw new DaxError(`related-no-active-relationship:${fromTable}->${toTable}`);
  return rel;
}

/** Static row-context check, so a broken calculated column refuses
 * even when its table currently has no rows. */
function checkRowExpression(model: DataModel, table: string, node: DaxNode): void {
  switch (node.kind) {
    case 'literal':
      return;
    case 'measure': {
      if (isDeclaredColumn(model, table, node.name)) return;
      if (
        model.measures.some((measure) => measure.name.toLowerCase() === node.name.toLowerCase())
      ) {
        throw new DaxError(`calculated-column-measure:[${node.name}]`);
      }
      throw new DaxError(`unknown-column:${table}[${node.name}]`);
    }
    case 'column': {
      const target = canonicalTableName(model, node.table);
      if (!target) throw new DaxError(`unknown-table:${node.table}`);
      if (target.toLowerCase() !== table.toLowerCase()) {
        throw new DaxError(`calculated-column-cross-table:${table}->${target}[${node.column}]`);
      }
      if (!isDeclaredColumn(model, target, node.column)) {
        throw new DaxError(`unknown-column:${node.table}[${node.column}]`);
      }
      return;
    }
    case 'table':
      throw new DaxError(`calculated-column-table:${node.table}`);
    case 'negate':
      checkRowExpression(model, table, node.node);
      return;
    case 'binary':
      checkRowExpression(model, table, node.left);
      checkRowExpression(model, table, node.right);
      return;
    case 'call': {
      if (node.name === 'RELATED') {
        const arg = node.args[0];
        if (node.args.length !== 1 || !arg || arg.kind !== 'column') {
          throw new DaxError('dax-argument:RELATED');
        }
        const target = canonicalTableName(model, arg.table);
        if (!target) throw new DaxError(`unknown-table:${arg.table}`);
        if (!isDeclaredColumn(model, target, arg.column)) {
          throw new DaxError(`unknown-column:${arg.table}[${arg.column}]`);
        }
        relatedRelationship(model, table, target);
        return;
      }
      if (AGGREGATE_FUNCTIONS.includes(node.name)) {
        throw new DaxError(`calculated-column-aggregation:${node.name}`);
      }
      if (!(SCALAR_FUNCTIONS as readonly string[]).includes(node.name)) {
        throw new DaxError(`unknown-function:${node.name}`);
      }
      for (const arg of node.args) checkRowExpression(model, table, arg);
      return;
    }
  }
}

function evaluateRowNode(ctx: RowContext, node: DaxNode): DaxValue {
  switch (node.kind) {
    case 'literal':
      return node.value;
    case 'measure':
      // Own-table column shorthand; checkRowExpression already
      // refused measure references and unknown names.
      return rowValue(ctx.row, node.name);
    case 'column':
      return rowValue(ctx.row, node.column);
    case 'table':
      throw new DaxError(`calculated-column-table:${node.table}`);
    case 'negate': {
      const value = evaluateRowNode(ctx, node.node);
      return typeof value === 'number' ? -value : null;
    }
    case 'binary': {
      if (node.op === '&&') {
        return (
          evaluateRowNode(ctx, node.left) === true && evaluateRowNode(ctx, node.right) === true
        );
      }
      if (node.op === '||') {
        return (
          evaluateRowNode(ctx, node.left) === true || evaluateRowNode(ctx, node.right) === true
        );
      }
      return applyBinary(
        node.op,
        evaluateRowNode(ctx, node.left),
        evaluateRowNode(ctx, node.right),
      );
    }
    case 'call': {
      if (node.name === 'RELATED') {
        const arg = node.args[0] as Extract<DaxNode, { kind: 'column' }>;
        const target = canonicalTableName(ctx.model, arg.table) as string;
        const rel = relatedRelationship(ctx.model, ctx.table, target);
        const key = rowValue(ctx.row, rel.fromColumn);
        if (key === null) return null;
        const lookup = dataRows(ctx.data, target).find(
          (candidate) => rowValue(candidate, rel.toColumn) === key,
        );
        return lookup ? rowValue(lookup, arg.column) : null;
      }
      const scalar = evaluateScalarCall(node.name, node.args, (arg) => evaluateRowNode(ctx, arg));
      if (scalar !== undefined) return scalar;
      throw new DaxError(`unknown-function:${node.name}`);
    }
  }
}

/** Materialise every calculated column into a copy of `data`, in
 * dependency order. Fail-closed per column: a refusing column is
 * left absent and named in `errors`; independent columns still
 * materialise. */
export function materializeCalculatedColumns(
  model: DataModel,
  data: DataModelData,
): MaterializedDataModel {
  const out: DataModelData = Object.fromEntries(
    Object.entries(data).map(([table, rows]) => [table, rows.map((row) => ({ ...row }))]),
  );
  const errors: string[] = [];
  const keyOf = (table: string, name: string) => `${table.toLowerCase()}|${name.toLowerCase()}`;
  const columns = new Map<string, { column: DataModelCalculatedColumn; table: string }>();
  for (const column of model.calculatedColumns) {
    const table = canonicalTableName(model, column.table);
    if (!table) {
      errors.push(`unknown-table:${column.table}`);
      continue;
    }
    const key = keyOf(table, column.name);
    if (columns.has(key)) {
      errors.push(`duplicate-column:${table}[${column.name}]`);
      continue;
    }
    columns.set(key, { column, table });
  }
  const cycleLabels = new Set(calculatedColumnCycleLabels(model));
  const state = new Map<string, 'done' | 'failed'>();
  const materialize = (key: string): boolean => {
    const settled = state.get(key);
    if (settled) return settled === 'done';
    const { column, table } = columns.get(key) as {
      column: DataModelCalculatedColumn;
      table: string;
    };
    const label = `${table}[${column.name}]`;
    const fail = (error: string): boolean => {
      errors.push(error);
      state.set(key, 'failed');
      return false;
    };
    if (cycleLabels.has(label)) return fail(`calculated-column-cycle:${label}`);
    // Dependencies first, so referenced calculated columns (own table
    // or through RELATED) are present in the rows being read.
    const refs = daxReferences(column.expression);
    const dependencies = [
      ...refs.columns.map((ref) => keyOf(ref.table, ref.column)),
      ...refs.measures.map((name) => keyOf(table, name)),
    ].filter((dependency) => columns.has(dependency));
    for (const dependency of dependencies) {
      if (!materialize(dependency)) {
        return fail(`calculated-column-dependency-failed:${label}`);
      }
    }
    try {
      const node = parseDax(column.expression);
      checkRowExpression(model, table, node);
      const rows = dataRows(out, table);
      const values = rows.map((row) => evaluateRowNode({ model, data: out, table, row }, node));
      rows.forEach((row, index) => {
        row[column.name] = values[index] as DaxValue;
      });
      if (!(table in out)) out[table] = rows;
      state.set(key, 'done');
      return true;
    } catch (error) {
      const reason = error instanceof DaxError ? error.message : `dax-error:${String(error)}`;
      return fail(`calculated-column:${label}:${reason}`);
    }
  };
  for (const key of columns.keys()) materialize(key);
  return { data: out, errors: [...new Set(errors)] };
}

/** Calculated columns an expression reads, following measure
 * references, as `Table[Name]` labels. */
function referencedCalculatedColumns(
  expression: string,
  model: DataModel,
  seenMeasures = new Set<string>(),
): Set<string> {
  const labels = new Set<string>();
  const refs = daxReferences(expression);
  for (const ref of refs.columns) {
    const match = model.calculatedColumns.find(
      (column) =>
        column.table.toLowerCase() === ref.table.toLowerCase() &&
        column.name.toLowerCase() === ref.column.toLowerCase(),
    );
    if (match) {
      const table = canonicalTableName(model, match.table) ?? match.table;
      labels.add(`${table}[${match.name}]`);
    }
  }
  for (const name of refs.measures) {
    const measure = model.measures.find(
      (candidate) => candidate.name.toLowerCase() === name.toLowerCase(),
    );
    if (measure && !seenMeasures.has(measure.name.toLowerCase())) {
      seenMeasures.add(measure.name.toLowerCase());
      for (const label of referencedCalculatedColumns(measure.expression, model, seenMeasures)) {
        labels.add(label);
      }
    }
  }
  return labels;
}

/** Evaluate a DAX measure expression against model data under an
 * optional filter context. Calculated columns are materialised
 * first, so aggregations and filters may name them; a broken
 * calculated column the expression actually reads refuses by name,
 * an unrelated broken one does not block the measure. Fail-closed:
 * `{ value: null, error }` names the problem instead of returning a
 * guessed number. */
export function evaluateDax(
  expression: string,
  model: DataModel,
  data: DataModelData,
  filters: DaxFilter[] = [],
): DaxResult {
  try {
    const materialized = materializeCalculatedColumns(model, data);
    if (materialized.errors.length > 0) {
      const referenced = referencedCalculatedColumns(expression, model);
      const blocking = materialized.errors.find((error) =>
        [...referenced].some(
          (label) =>
            error === `calculated-column-cycle:${label}` ||
            error.startsWith(`calculated-column:${label}:`) ||
            error === `calculated-column-dependency-failed:${label}`,
        ),
      );
      if (blocking) return { value: null, error: blocking };
    }
    const value = evaluateNode(
      { model, data: materialized.data, filters, evaluating: new Set() },
      parseDax(expression),
    );
    return { value, error: null };
  } catch (error) {
    return {
      value: null,
      error: error instanceof DaxError ? error.message : `dax-error:${String(error)}`,
    };
  }
}

export interface CubeCall {
  function: string;
  connection: string;
  /** Member/set expression arguments after the connection, verbatim. */
  arguments: string[];
  caption: string | null;
  error: string | null;
}

const CUBE_FUNCTIONS: Record<string, { min: number; max: number }> = {
  CUBEMEMBER: { min: 2, max: 3 },
  CUBEMEMBERPROPERTY: { min: 3, max: 3 },
  CUBEKPIMEMBER: { min: 3, max: 4 },
  CUBERANKEDMEMBER: { min: 3, max: 4 },
  CUBESET: { min: 2, max: 4 },
  CUBESETCOUNT: { min: 1, max: 1 },
  CUBEVALUE: { min: 1, max: 255 },
};

/** Parse a CUBE* formula call (PLAN 86) into connection + member
 * arguments so the sheet engine can route it at the data model.
 * Returns null for non-CUBE expressions; a malformed CUBE call
 * returns the call with a named error, never a silent null. */
export function parseCubeCall(expression: string): CubeCall | null {
  const match = /^\s*(CUBE[A-Z]+)\s*\((.*)\)\s*$/is.exec(expression);
  if (!match) return null;
  const fn = (match[1] as string).toUpperCase();
  const spec = CUBE_FUNCTIONS[fn];
  if (!spec) {
    return {
      function: fn,
      connection: '',
      arguments: [],
      caption: null,
      error: `unknown-cube-function:${fn}`,
    };
  }
  const inner = match[2] as string;
  const args: string[] = [];
  let depth = 0;
  let inString = false;
  let current = '';
  for (let index = 0; index < inner.length; index += 1) {
    const char = inner[index] as string;
    if (char === '"') {
      if (inString && inner[index + 1] === '"') {
        current += '""';
        index += 1;
        continue;
      }
      inString = !inString;
    } else if (!inString && (char === '(' || char === '[')) depth += 1;
    else if (!inString && (char === ')' || char === ']')) depth -= 1;
    if (char === ',' && !inString && depth === 0) {
      args.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim() !== '' || args.length > 0) args.push(current.trim());
  const unquote = (value: string): string | null =>
    value.startsWith('"') && value.endsWith('"') && value.length >= 2
      ? value.slice(1, -1).replace(/""/g, '"')
      : null;
  if (args.length < spec.min || args.length > spec.max) {
    return {
      function: fn,
      connection: unquote(args[0] ?? '') ?? '',
      arguments: args.slice(1),
      caption: null,
      error: `cube-argument-count:${fn}:${args.length}`,
    };
  }
  const connection = fn === 'CUBESETCOUNT' ? '' : unquote(args[0] ?? '');
  if (connection === null) {
    return {
      function: fn,
      connection: '',
      arguments: args.slice(1),
      caption: null,
      error: `cube-connection-not-string:${fn}`,
    };
  }
  const rest = fn === 'CUBESETCOUNT' ? args : args.slice(1);
  const captionArg =
    (fn === 'CUBEMEMBER' ||
      fn === 'CUBEKPIMEMBER' ||
      fn === 'CUBERANKEDMEMBER' ||
      fn === 'CUBESET') &&
    rest.length > 1
      ? unquote(rest[rest.length - 1] as string)
      : null;
  return {
    function: fn,
    connection,
    arguments: captionArg === null ? rest : rest.slice(0, -1),
    caption: captionArg,
    error: null,
  };
}
