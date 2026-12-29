import type { FieldContext } from './part-01';

/** Safe formula evaluator: arithmetic, comparisons, aggregate functions. */
export function evaluateFormula(expression: string, context: FieldContext): number {
  const values: Record<string, number[]> = {
    ABOVE: context.tableValues?.above ?? [],
    BELOW: context.tableValues?.below ?? [],
    LEFT: context.tableValues?.left ?? [],
    RIGHT: context.tableValues?.right ?? [],
  };
  let expr = expression.toUpperCase();
  expr = expr.replace(
    /\b(SUM|AVERAGE|COUNT|MIN|MAX|PRODUCT)\s*\(\s*(ABOVE|BELOW|LEFT|RIGHT)\s*\)/g,
    (_match, fn: string, range: string) => {
      const list = values[range] ?? [];
      const result =
        fn === 'SUM'
          ? list.reduce((a, b) => a + b, 0)
          : fn === 'COUNT'
            ? list.length
            : fn === 'AVERAGE'
              ? list.length
                ? list.reduce((a, b) => a + b, 0) / list.length
                : 0
              : fn === 'MIN'
                ? list.length
                  ? Math.min(...list)
                  : 0
                : fn === 'MAX'
                  ? list.length
                    ? Math.max(...list)
                    : 0
                  : list.reduce((a, b) => a * b, 1);
      return `(${result})`;
    },
  );
  const tokens = expr.match(/\d+(?:\.\d+)?|[A-Z]+|<=|>=|<>|[-+*/^%(),=<>&|!]/g) ?? [];
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  function parseComparison(): number {
    let left = parseAdditive();
    while (['=', '<>', '<', '>', '<=', '>='].includes(peek() ?? '')) {
      const op = next();
      const right = parseAdditive();
      left =
        op === '='
          ? Number(left === right)
          : op === '<>'
            ? Number(left !== right)
            : op === '<'
              ? Number(left < right)
              : op === '>'
                ? Number(left > right)
                : op === '<='
                  ? Number(left <= right)
                  : Number(left >= right);
    }
    return left;
  }
  function parseAdditive(): number {
    let left = parseMultiplicative();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const right = parseMultiplicative();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }
  function parseMultiplicative(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next();
      const right = parsePower();
      left =
        op === '*' ? left * right : op === '/' ? (right === 0 ? 0 : left / right) : left % right;
    }
    return left;
  }
  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      next();
      return base ** parsePower();
    }
    return base;
  }
  function parseUnary(): number {
    if (peek() === '-') {
      next();
      return -parseUnary();
    }
    if (peek() === '+') {
      next();
      return parseUnary();
    }
    return parseAtom();
  }
  function parseAtom(): number {
    const token = next();
    if (token === undefined) return 0;
    if (token === '(') {
      const value = parseComparison();
      if (peek() === ')') next();
      return value;
    }
    if (/^\d/.test(token)) return Number(token);
    if (/^[A-Z]+$/.test(token)) {
      const args: number[] = [];
      if (peek() === '(') {
        next();
        if (peek() !== ')') {
          args.push(parseComparison());
          while (peek() === ',' || peek() === ';') {
            next();
            args.push(parseComparison());
          }
        }
        if (peek() === ')') next();
      }
      switch (token) {
        case 'SUM':
          return args.reduce((a, b) => a + b, 0);
        case 'AVERAGE':
          return args.length ? args.reduce((a, b) => a + b, 0) / args.length : 0;
        case 'COUNT':
          return args.length;
        case 'MIN':
          return args.length ? Math.min(...args) : 0;
        case 'MAX':
          return args.length ? Math.max(...args) : 0;
        case 'PRODUCT':
          return args.reduce((a, b) => a * b, 1);
        case 'ROUND':
          return Math.round((args[0] ?? 0) * 10 ** (args[1] ?? 0)) / 10 ** (args[1] ?? 0);
        case 'ABS':
          return Math.abs(args[0] ?? 0);
        case 'INT':
          return Math.floor(args[0] ?? 0);
        case 'MOD':
          return (args[1] ?? 0) === 0 ? 0 : (args[0] ?? 0) % (args[1] ?? 1);
        case 'SIGN':
          return Math.sign(args[0] ?? 0);
        case 'DEFINED':
          return 0;
        default:
          return 0;
      }
    }
    return 0;
  }
  const result = parseComparison();
  return Number.isFinite(result) ? result : 0;
}

export function property(context: FieldContext, key: string): string {
  const value = context.properties?.[key] ?? context.customProperties?.[key];
  return value === undefined ? '' : String(value);
}

export function dateValue(context: FieldContext, key?: string): Date {
  const raw = key ? property(context, key) : context.now;
  const date = raw ? new Date(raw) : new Date();
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

export function compareValues(left: string, op: string, right: string): boolean {
  const ln = Number(left);
  const rn = Number(right);
  const numeric =
    left.trim() !== '' && right.trim() !== '' && Number.isFinite(ln) && Number.isFinite(rn);
  const a = numeric ? ln : left.toLowerCase();
  const b = numeric ? rn : right.toLowerCase();
  switch (op) {
    case '=':
      return a === b;
    case '<>':
      return a !== b;
    case '<':
      return a < b;
    case '>':
      return a > b;
    case '<=':
      return a <= b;
    case '>=':
      return a >= b;
    default:
      return false;
  }
}

export const STATUS_ONLY = new Set([
  'EMBED',
  'LINK',
  'SHAPE',
  'DATABASE',
  'INCLUDETEXT',
  'INCLUDEPICTURE',
  'BARCODE',
  'DISPLAYBARCODE',
  'MERGEBARCODE',
  'PRINT',
  'PRIVATE',
]);
export const HIDDEN = new Set(['TA', 'TC', 'XE', 'RD', 'NEXT']);
