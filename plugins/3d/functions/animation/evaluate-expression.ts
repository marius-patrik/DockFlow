import { finite } from './finite';

/** Safe driver expression: numbers, vars, frame/pi, + - * / % ** ( ),
 * whitelisted math functions. Parsed, never eval'd. */
export function evaluateExpression(expression: string, vars: Record<string, number>): number {
  const tokens =
    expression.match(/\d+\.?\d*(?:e[+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|\*\*|[-+*/%(),]/gi) ?? [];
  let pos = 0;
  const fns: Record<string, (...args: number[]) => number> = {
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    atan2: Math.atan2,
    sqrt: Math.sqrt,
    abs: Math.abs,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    exp: Math.exp,
    log: Math.log,
    min: Math.min,
    max: Math.max,
    pow: Math.pow,
    radians: (v) => (v * Math.PI) / 180,
    degrees: (v) => (v * 180) / Math.PI,
  };
  const peek = () => tokens[pos];
  function parseExpr(): number {
    let value = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = tokens[pos++];
      const rhs = parseTerm();
      value = op === '+' ? value + rhs : value - rhs;
    }
    return value;
  }
  function parseTerm(): number {
    let value = parseFactor();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = tokens[pos++];
      const rhs = parseFactor();
      value = op === '*' ? value * rhs : op === '/' ? value / rhs : value % rhs;
    }
    return value;
  }
  function parseFactor(): number {
    let value = parseAtom();
    if (peek() === '**') {
      pos += 1;
      value = value ** parseFactor();
    }
    return value;
  }
  function parseAtom(): number {
    const token = tokens[pos++];
    if (token === undefined) throw new Error('Unexpected end of driver expression');
    if (token === '-') return -parseAtom();
    if (token === '+') return parseAtom();
    if (token === '(') {
      const value = parseExpr();
      if (tokens[pos++] !== ')') throw new Error('Missing ) in driver expression');
      return value;
    }
    if (/^\d/.test(token)) return Number(token);
    if (peek() === '(') {
      const fn = fns[token.toLowerCase()];
      if (!fn) throw new Error(`Unknown driver function ${token}`);
      pos += 1;
      const args: number[] = [];
      if (peek() !== ')') {
        args.push(parseExpr());
        while (peek() === ',') {
          pos += 1;
          args.push(parseExpr());
        }
      }
      if (tokens[pos++] !== ')') throw new Error('Missing ) in driver expression');
      return fn(...args);
    }
    if (token in vars) return vars[token] as number;
    if (token === 'pi') return Math.PI;
    throw new Error(`Unknown driver variable ${token}`);
  }
  const result = parseExpr();
  if (pos !== tokens.length) throw new Error('Trailing tokens in driver expression');
  return finite(result, 0);
}
