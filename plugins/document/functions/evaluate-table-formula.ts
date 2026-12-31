import { formatFormulaValue } from './format-formula-value';
import { parseCellReference } from './parse-cell-reference';
import { FORMULA_FUNCTIONS, type FormulaResult } from './tables';
/**
 * Word table formula over a text grid. `at` is the formula cell (for
 * ABOVE/LEFT/BELOW/RIGHT); bookmarks resolve through `bookmarks`.
 */
export function evaluateTableFormula(
  formula: string,
  grid: string[][],
  at: { row: number; col: number } = { row: 0, col: 0 },
  bookmarks: Record<string, number> = {},
  format?: string,
): FormulaResult {
  const source = formula.trim().replace(/^=/, '');
  const numeric = (row: number, col: number): number | null => {
    const text = grid[row]?.[col];
    if (text === undefined) return null;
    const parsed = Number.parseFloat(String(text).replace(/[^0-9.eE+-]/g, ''));
    return Number.isFinite(parsed) && /[0-9]/.test(String(text)) ? parsed : null;
  };
  const positional = (direction: string): number[] => {
    const values: number[] = [];
    const step =
      direction === 'ABOVE'
        ? [-1, 0]
        : direction === 'BELOW'
          ? [1, 0]
          : direction === 'LEFT'
            ? [0, -1]
            : [0, 1];
    let row = at.row + (step[0] ?? 0);
    let col = at.col + (step[1] ?? 0);
    while (row >= 0 && col >= 0 && row < grid.length && col < (grid[row]?.length ?? 0)) {
      const value = numeric(row, col);
      if (value === null) break;
      values.push(value);
      row += step[0] ?? 0;
      col += step[1] ?? 0;
    }
    return values;
  };
  const rangeValues = (from: string, to: string): number[] => {
    const a = parseCellReference(from);
    const b = parseCellReference(to);
    if (!a || !b) throw new Error('!Syntax Error');
    const values: number[] = [];
    for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r += 1) {
      for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c += 1) {
        const value = numeric(r, c);
        if (value !== null) values.push(value);
      }
    }
    return values;
  };

  let pos = 0;
  const peek = () => source[pos];
  const skipSpace = () => {
    while (source[pos] === ' ') pos += 1;
  };

  function parseExpression(): number {
    let value = parseTerm();
    for (;;) {
      skipSpace();
      const op = source.slice(pos, pos + 2);
      if (['<=', '>=', '<>'].includes(op)) {
        pos += 2;
        const right = parseTerm();
        value =
          op === '<='
            ? Number(value <= right)
            : op === '>='
              ? Number(value >= right)
              : Number(value !== right);
      } else if (peek() === '<' || peek() === '>' || peek() === '=') {
        const single = source[pos];
        pos += 1;
        const right = parseTerm();
        value =
          single === '<'
            ? Number(value < right)
            : single === '>'
              ? Number(value > right)
              : Number(value === right);
      } else if (peek() === '+' || peek() === '-') {
        const single = source[pos];
        pos += 1;
        const right = parseTerm();
        value = single === '+' ? value + right : value - right;
      } else return value;
    }
  }
  function parseTerm(): number {
    let value = parseFactor();
    for (;;) {
      skipSpace();
      if (peek() === '*' || peek() === '/' || peek() === '%') {
        const op = source[pos];
        pos += 1;
        const right = parseFactor();
        value = op === '*' ? value * right : op === '/' ? value / right : value % right;
      } else return value;
    }
  }
  function parseFactor(): number {
    skipSpace();
    if (peek() === '-') {
      pos += 1;
      return -parseFactor();
    }
    if (peek() === '+') {
      pos += 1;
      return parseFactor();
    }
    let value = parsePrimary();
    skipSpace();
    if (peek() === '^') {
      pos += 1;
      value = value ** parseFactor();
    }
    return value;
  }
  function parseArguments(): number[][] {
    const args: number[][] = [];
    skipSpace();
    if (peek() === ')') {
      pos += 1;
      return args;
    }
    for (;;) {
      skipSpace();
      const rest = source.slice(pos);
      const positionalMatch = /^(ABOVE|LEFT|BELOW|RIGHT)\b/i.exec(rest);
      const rangeMatch = /^([A-Z]+[0-9]+)\s*:\s*([A-Z]+[0-9]+)/i.exec(rest);
      if (positionalMatch) {
        pos += positionalMatch[0].length;
        args.push(positional(positionalMatch[1]!.toUpperCase()));
      } else if (rangeMatch) {
        pos += rangeMatch[0].length;
        args.push(rangeValues(rangeMatch[1] ?? '', rangeMatch[2] ?? ''));
      } else {
        args.push([parseExpression()]);
      }
      skipSpace();
      if (peek() === ',') {
        pos += 1;
        continue;
      }
      if (peek() === ')') {
        pos += 1;
        return args;
      }
      throw new Error('!Syntax Error');
    }
  }
  function parsePrimary(): number {
    skipSpace();
    if (peek() === '(') {
      pos += 1;
      const value = parseExpression();
      skipSpace();
      if (peek() !== ')') throw new Error('!Syntax Error');
      pos += 1;
      return value;
    }
    const rest = source.slice(pos);
    const numberMatch = /^[0-9]*\.?[0-9]+/.exec(rest);
    if (numberMatch) {
      pos += numberMatch[0].length;
      return Number(numberMatch[0]);
    }
    const nameMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
    if (!nameMatch) throw new Error('!Syntax Error');
    const name = nameMatch[0].toUpperCase();
    pos += nameMatch[0].length;
    skipSpace();
    if (peek() === '(') {
      if (!(FORMULA_FUNCTIONS as readonly string[]).includes(name))
        throw new Error('!Syntax Error');
      pos += 1;
      const args = parseArguments();
      const flat = args.flat();
      const first = args[0]?.[0] ?? 0;
      switch (name) {
        case 'SUM':
          return flat.reduce((total, value) => total + value, 0);
        case 'AVERAGE':
          return flat.length ? flat.reduce((t, v) => t + v, 0) / flat.length : 0;
        case 'COUNT':
          return flat.length;
        case 'MAX':
          return flat.length ? Math.max(...flat) : 0;
        case 'MIN':
          return flat.length ? Math.min(...flat) : 0;
        case 'PRODUCT':
          return flat.reduce((total, value) => total * value, 1);
        case 'IF':
          return first !== 0 ? (args[1]?.[0] ?? 0) : (args[2]?.[0] ?? 0);
        case 'ROUND': {
          const digits = args[1]?.[0] ?? 0;
          const factor = 10 ** digits;
          return Math.round(first * factor) / factor;
        }
        case 'ABS':
          return Math.abs(first);
        case 'INT':
          return Math.floor(first);
        case 'MOD':
          return first % (args[1]?.[0] ?? 1);
        case 'SIGN':
          return Math.sign(first);
        case 'DEFINED':
          return args.length > 0 && (args[0]?.length ?? 0) > 0 ? 1 : 0;
        case 'AND':
          return flat.every((value) => value !== 0) ? 1 : 0;
        case 'OR':
          return flat.some((value) => value !== 0) ? 1 : 0;
        case 'NOT':
          return first === 0 ? 1 : 0;
        default:
          throw new Error('!Syntax Error');
      }
    }
    if (name === 'TRUE') return 1;
    if (name === 'FALSE') return 0;
    const cell = parseCellReference(name);
    if (cell) return numeric(cell.row, cell.col) ?? 0;
    const bookmark = bookmarks[name] ?? bookmarks[nameMatch[0]];
    if (bookmark === undefined) throw new Error('!Undefined Bookmark');
    return bookmark;
  }

  try {
    if (!source) throw new Error('!Syntax Error');
    const value = parseExpression();
    skipSpace();
    if (pos < source.length) throw new Error('!Syntax Error');
    if (!Number.isFinite(value)) throw new Error('!Syntax Error');
    return { value, formatted: formatFormulaValue(value, format), error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : '!Syntax Error';
    return { value: null, formatted: message, error: message };
  }
}
