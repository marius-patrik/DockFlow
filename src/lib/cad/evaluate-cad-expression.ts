/**
 * CAD parameter expression evaluator (docs/plans/fusion360-editor.md
 * § Parameters): arithmetic over named parameters — `+ - * / % ^`,
 * parentheses, unary minus, `pi`, and sin/cos/tan (degrees), sqrt, abs,
 * min, max, floor, ceil, round. Recursive descent; unknown names and
 * malformed input are named errors, never silent zeroes.
 */

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: (deg) => Math.sin((deg * Math.PI) / 180),
  cos: (deg) => Math.cos((deg * Math.PI) / 180),
  tan: (deg) => Math.tan((deg * Math.PI) / 180),
  sqrt: Math.sqrt,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
};

interface Parser {
  text: string;
  pos: number;
  values: ReadonlyMap<string, number>;
}

function peek(parser: Parser): string {
  return parser.text[parser.pos] ?? '';
}

function skipSpace(parser: Parser): void {
  while (peek(parser) === ' ' || peek(parser) === '\t') parser.pos++;
}

function parseExpression(parser: Parser): number {
  let value = parseTerm(parser);
  for (;;) {
    skipSpace(parser);
    const op = peek(parser);
    if (op !== '+' && op !== '-') return value;
    parser.pos++;
    const rhs = parseTerm(parser);
    value = op === '+' ? value + rhs : value - rhs;
  }
}

function parseTerm(parser: Parser): number {
  let value = parsePower(parser);
  for (;;) {
    skipSpace(parser);
    const op = peek(parser);
    if (op !== '*' && op !== '/' && op !== '%') return value;
    parser.pos++;
    const rhs = parsePower(parser);
    if ((op === '/' || op === '%') && rhs === 0) {
      throw new Error(`expression "${parser.text}": division by zero`);
    }
    value = op === '*' ? value * rhs : op === '/' ? value / rhs : value % rhs;
  }
}

function parsePower(parser: Parser): number {
  const base = parseUnary(parser);
  skipSpace(parser);
  if (peek(parser) !== '^') return base;
  parser.pos++;
  return base ** parsePower(parser);
}

function parseUnary(parser: Parser): number {
  skipSpace(parser);
  if (peek(parser) === '-') {
    parser.pos++;
    return -parseUnary(parser);
  }
  if (peek(parser) === '+') {
    parser.pos++;
    return parseUnary(parser);
  }
  return parseAtom(parser);
}

function parseAtom(parser: Parser): number {
  skipSpace(parser);
  const char = peek(parser);
  if (char === '(') {
    parser.pos++;
    const value = parseExpression(parser);
    skipSpace(parser);
    if (peek(parser) !== ')') throw new Error(`expression "${parser.text}": missing )`);
    parser.pos++;
    return value;
  }
  const number = /^[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?/.exec(parser.text.slice(parser.pos));
  if (number) {
    parser.pos += number[0].length;
    return Number(number[0]);
  }
  const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(parser.text.slice(parser.pos));
  if (name) {
    parser.pos += name[0].length;
    skipSpace(parser);
    if (peek(parser) === '(') {
      const fn = FUNCTIONS[name[0]];
      if (!fn) throw new Error(`expression "${parser.text}": unknown function ${name[0]}`);
      parser.pos++;
      const args = [parseExpression(parser)];
      skipSpace(parser);
      while (peek(parser) === ',') {
        parser.pos++;
        args.push(parseExpression(parser));
        skipSpace(parser);
      }
      if (peek(parser) !== ')') throw new Error(`expression "${parser.text}": missing )`);
      parser.pos++;
      return fn(...args);
    }
    if (name[0] === 'pi') return Math.PI;
    const value = parser.values.get(name[0]);
    if (value === undefined) {
      throw new Error(`expression "${parser.text}": unknown parameter ${name[0]}`);
    }
    return value;
  }
  throw new Error(`expression "${parser.text}": unexpected "${char || 'end of input'}"`);
}

/** Evaluate one parameter expression against resolved parameter values. */
export function evaluateCadExpression(text: string, values: ReadonlyMap<string, number>): number {
  const parser: Parser = { text, pos: 0, values };
  const value = parseExpression(parser);
  skipSpace(parser);
  if (parser.pos !== text.length) {
    throw new Error(`expression "${text}": trailing "${text.slice(parser.pos)}"`);
  }
  if (!Number.isFinite(value)) throw new Error(`expression "${text}": result is not finite`);
  return value;
}
