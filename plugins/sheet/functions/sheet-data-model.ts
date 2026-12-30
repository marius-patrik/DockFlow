/* Sheet data-model engine (PLAN 86): the model behind Data Tools'
 * Relationships / Manage Data Model / measures surface. Pure model —
 * tables, many-to-one relationships, measures and calculated columns,
 * with named validation errors and filter-propagation paths. DAX is
 * checked for reference integrity and evaluated by `evaluateDax`
 * below; CUBE calls are parsed by `parseCubeCall`. */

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
      expression.startsWith('<=', index)
    ) {
      tokens.push(expression.slice(index, index + 2));
      index += 2;
    } else if ('(),+-*/=<>'.includes(char)) {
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
    while (peek() === '+' || peek() === '-') {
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
      const node = parseComparison();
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
        args.push(parseComparison());
        while (peek() === ',') {
          next();
          args.push(parseComparison());
        }
      }
      expect(')');
      return { kind: 'call', name: name.toUpperCase(), args };
    }
    return { kind: 'table', table: name };
  };

  const node = parseComparison();
  if (pos !== tokens.length) throw new DaxError(`dax-parse:trailing:${tokens[pos]}`);
  return node;
}

interface DaxContext {
  model: DataModel;
  data: DataModelData;
  filters: DaxFilter[];
  evaluating: Set<string>;
}

function canonicalTable(ctx: DaxContext, table: string): string {
  const found = ctx.model.tables.find(
    (candidate) => candidate.name.toLowerCase() === table.toLowerCase(),
  );
  if (!found) throw new DaxError(`unknown-table:${table}`);
  return found.name;
}

function rowsFor(ctx: DaxContext, table: string): Array<Record<string, DaxValue>> {
  const canonical = canonicalTable(ctx, table);
  const rows =
    ctx.data[canonical] ??
    Object.entries(ctx.data).find(
      ([name]) => name.toLowerCase() === canonical.toLowerCase(),
    )?.[1] ??
    [];
  return rows.filter((row) =>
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
    return compareDax(row[filter.column] ?? null, filter.op, filter.value);
  }
  for (const rel of ctx.model.relationships) {
    if (!rel.active) continue;
    if (
      rel.fromTable.toLowerCase() === table.toLowerCase() &&
      rel.toTable.toLowerCase() === filter.table.toLowerCase()
    ) {
      const lookup = (ctx.data[rel.toTable] ?? []).find(
        (candidate) => candidate[rel.toColumn] === row[rel.fromColumn],
      );
      return lookup ? compareDax(lookup[filter.column] ?? null, filter.op, filter.value) : false;
    }
    if (
      rel.crossFilter === 'both' &&
      rel.toTable.toLowerCase() === table.toLowerCase() &&
      rel.fromTable.toLowerCase() === filter.table.toLowerCase()
    ) {
      return (ctx.data[rel.fromTable] ?? []).some(
        (candidate) =>
          candidate[rel.fromColumn] === row[rel.toColumn] &&
          compareDax(candidate[filter.column] ?? null, filter.op, filter.value),
      );
    }
  }
  return true;
}

function columnValues(ctx: DaxContext, node: DaxNode): DaxValue[] {
  if (node.kind !== 'column') throw new DaxError('dax-argument:expected-column');
  const table = canonicalTable(ctx, node.table);
  const declared = ctx.model.tables
    .find((candidate) => candidate.name === table)
    ?.columns.some((column) => column.toLowerCase() === node.column.toLowerCase());
  if (!declared) throw new DaxError(`unknown-column:${node.table}[${node.column}]`);
  return rowsFor(ctx, table).map((row) => row[node.column] ?? null);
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
      const left = evaluateNode(ctx, node.left);
      const right = evaluateNode(ctx, node.right);
      if (['=', '<>', '>', '>=', '<', '<='].includes(node.op)) {
        return compareDax(left, node.op, right);
      }
      if (typeof left !== 'number' || typeof right !== 'number') return null;
      switch (node.op) {
        case '+':
          return left + right;
        case '-':
          return left - right;
        case '*':
          return left * right;
        case '/':
          return right === 0 ? null : left / right;
        default:
          throw new DaxError(`unknown-operator:${node.op}`);
      }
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
  switch (name) {
    case 'DIVIDE': {
      if (args.length < 2 || args.length > 3) throw new DaxError('dax-argument:DIVIDE');
      const numerator = evaluateNode(ctx, args[0] as DaxNode);
      const denominator = evaluateNode(ctx, args[1] as DaxNode);
      if (typeof numerator !== 'number' || typeof denominator !== 'number' || denominator === 0) {
        return args[2] ? evaluateNode(ctx, args[2]) : null;
      }
      return numerator / denominator;
    }
    case 'IF': {
      if (args.length < 2 || args.length > 3) throw new DaxError('dax-argument:IF');
      return evaluateNode(ctx, args[0] as DaxNode) === true
        ? evaluateNode(ctx, args[1] as DaxNode)
        : args[2]
          ? evaluateNode(ctx, args[2])
          : null;
    }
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
          const value = evaluateNode(ctx, arg.right);
          const filter: DaxFilter = {
            table: canonicalTable(ctx, arg.left.table),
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

/** Evaluate a DAX measure expression against model data under an
 * optional filter context. Fail-closed: `{ value: null, error }`
 * names the problem instead of returning a guessed number. */
export function evaluateDax(
  expression: string,
  model: DataModel,
  data: DataModelData,
  filters: DaxFilter[] = [],
): DaxResult {
  try {
    const value = evaluateNode(
      { model, data, filters, evaluating: new Set() },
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
