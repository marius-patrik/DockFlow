import {
  type DataModel,
  type DataModelData,
  type DaxContext,
  DaxError,
  type DaxFilter,
  type DaxNode,
  type DaxResult,
  type DaxValue,
} from '@dockflow/plugin-sheet/functions/sheet-data-model';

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
