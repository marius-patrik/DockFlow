/**
 * CAD parameter expression evaluator (.agents/requirements/fusion360-editor.md
 * § Parameters, parity §9): arithmetic over named parameters —
 * `+ - * / % ^`, parentheses, unary minus, `pi`, sin/cos/tan (degrees),
 * sqrt, abs, min, max, floor, ceil, round — plus unit suffixes on
 * numbers (`10mm`, `2.5cm`, `1in`, `0.5m`, `45deg`, converted to
 * mm/degrees), comparisons (`> < >= <= == !=`, yielding 1/0), boolean
 * `&&`/`||`/`!`, and lazy conditionals `if(cond, then, else)` (the
 * untaken branch is parsed but never evaluated). Length/angle
 * dimensions are tracked: adding millimetres to degrees is a named
 * unit-mismatch error, never a silent number. Recursive descent;
 * unknown names and malformed input are named errors.
 */

interface Quantity {
  value: number;
  /** Length exponent: 1 = mm, 2 = mm², 0 = unitless. */
  length: number;
  /** Angle exponent: 1 = degrees. */
  angle: number;
}

const plain = (value: number): Quantity => ({ value, length: 0, angle: 0 });

const UNIT_SUFFIXES: Record<'mm' | 'cm' | 'm' | 'in' | 'deg', Quantity> = {
  mm: { value: 1, length: 1, angle: 0 },
  cm: { value: 10, length: 1, angle: 0 },
  m: { value: 1000, length: 1, angle: 0 },
  in: { value: 25.4, length: 1, angle: 0 },
  deg: { value: 1, length: 0, angle: 1 },
};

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
  /** >0 while parsing the untaken branch of `if(...)`: syntax is
   * consumed, values and name/unit errors are suppressed. */
  dead: number;
}

function peek(parser: Parser): string {
  return parser.text[parser.pos] ?? '';
}

function skipSpace(parser: Parser): void {
  while (peek(parser) === ' ' || peek(parser) === '\t') parser.pos++;
}

function dimensionName(quantity: Quantity): string {
  if (quantity.length === 1 && quantity.angle === 0) return 'length (mm)';
  if (quantity.length === 0 && quantity.angle === 1) return 'angle (deg)';
  if (quantity.length === 0 && quantity.angle === 0) return 'unitless';
  return `mm^${quantity.length}·deg^${quantity.angle}`;
}

/** Unitless operands adopt the other side's dimension (bare numbers in
 * dimension fields are millimetres); two different real dimensions clash. */
function requireCompatible(parser: Parser, a: Quantity, b: Quantity, op: string): Quantity {
  if (parser.dead > 0) return plain(0);
  const aPlain = a.length === 0 && a.angle === 0;
  const bPlain = b.length === 0 && b.angle === 0;
  if (aPlain) return b;
  if (bPlain) return a;
  if (a.length !== b.length || a.angle !== b.angle) {
    throw new Error(
      `expression "${parser.text}": unit mismatch for ${op}: ${dimensionName(a)} vs ${dimensionName(b)}`,
    );
  }
  return a;
}

function parseComparison(parser: Parser): Quantity {
  let value = parseExpression(parser);
  for (;;) {
    skipSpace(parser);
    const two = parser.text.slice(parser.pos, parser.pos + 2);
    const op =
      two === '>=' || two === '<=' || two === '==' || two === '!=' || two === '&&' || two === '||'
        ? two
        : peek(parser) === '>' || peek(parser) === '<'
          ? peek(parser)
          : null;
    if (!op) return value;
    parser.pos += op.length;
    const rhs = parseExpression(parser);
    if (parser.dead > 0) {
      value = plain(0);
      continue;
    }
    if (op !== '&&' && op !== '||') requireCompatible(parser, value, rhs, op);
    const result =
      op === '>'
        ? value.value > rhs.value
        : op === '<'
          ? value.value < rhs.value
          : op === '>='
            ? value.value >= rhs.value
            : op === '<='
              ? value.value <= rhs.value
              : op === '=='
                ? value.value === rhs.value
                : op === '!='
                  ? value.value !== rhs.value
                  : op === '&&'
                    ? value.value !== 0 && rhs.value !== 0
                    : value.value !== 0 || rhs.value !== 0;
    value = plain(result ? 1 : 0);
  }
}

function parseExpression(parser: Parser): Quantity {
  let value = parseTerm(parser);
  for (;;) {
    skipSpace(parser);
    const op = peek(parser);
    if (op !== '+' && op !== '-') return value;
    parser.pos++;
    const rhs = parseTerm(parser);
    const dimension = requireCompatible(parser, value, rhs, op);
    value = {
      ...dimension,
      value: op === '+' ? value.value + rhs.value : value.value - rhs.value,
    };
  }
}

function parseTerm(parser: Parser): Quantity {
  let value = parsePower(parser);
  for (;;) {
    skipSpace(parser);
    const op = peek(parser);
    if (op !== '*' && op !== '/' && op !== '%') return value;
    parser.pos++;
    const rhs = parsePower(parser);
    if (parser.dead > 0) {
      value = plain(0);
      continue;
    }
    if ((op === '/' || op === '%') && rhs.value === 0) {
      throw new Error(`expression "${parser.text}": division by zero`);
    }
    if (op === '%') {
      const dimension = requireCompatible(parser, value, rhs, op);
      value = { ...dimension, value: value.value % rhs.value };
    } else if (op === '*') {
      value = {
        value: value.value * rhs.value,
        length: value.length + rhs.length,
        angle: value.angle + rhs.angle,
      };
    } else {
      value = {
        value: value.value / rhs.value,
        length: value.length - rhs.length,
        angle: value.angle - rhs.angle,
      };
    }
  }
}

function parsePower(parser: Parser): Quantity {
  const base = parseUnary(parser);
  skipSpace(parser);
  if (peek(parser) !== '^') return base;
  parser.pos++;
  const exponent = parsePower(parser);
  if (parser.dead > 0) return plain(0);
  if (exponent.length !== 0 || exponent.angle !== 0) {
    throw new Error(`expression "${parser.text}": exponent must be unitless`);
  }
  return {
    value: base.value ** exponent.value,
    length: base.length * exponent.value,
    angle: base.angle * exponent.value,
  };
}

function parseUnary(parser: Parser): Quantity {
  skipSpace(parser);
  if (peek(parser) === '-') {
    parser.pos++;
    const value = parseUnary(parser);
    return { ...value, value: -value.value };
  }
  if (peek(parser) === '+') {
    parser.pos++;
    return parseUnary(parser);
  }
  if (peek(parser) === '!') {
    parser.pos++;
    const value = parseUnary(parser);
    return plain(parser.dead > 0 ? 0 : value.value === 0 ? 1 : 0);
  }
  return parseAtom(parser);
}

function parseAtom(parser: Parser): Quantity {
  skipSpace(parser);
  const char = peek(parser);
  if (char === '(') {
    parser.pos++;
    const value = parseComparison(parser);
    skipSpace(parser);
    if (peek(parser) !== ')') throw new Error(`expression "${parser.text}": missing )`);
    parser.pos++;
    return value;
  }
  const number = /^[0-9]*\.?[0-9]+([eE][+-]?.[0-9]+)?/.exec(parser.text.slice(parser.pos));
  if (number) {
    parser.pos += number[0].length;
    const unit = /^(mm|cm|in|deg|m)(?![A-Za-z0-9_])/.exec(parser.text.slice(parser.pos));
    if (unit) {
      parser.pos += unit[0].length;
      const suffix = UNIT_SUFFIXES[unit[0] as keyof typeof UNIT_SUFFIXES];
      return { ...suffix, value: Number(number[0]) * suffix.value };
    }
    return plain(Number(number[0]));
  }
  const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(parser.text.slice(parser.pos));
  if (name) {
    parser.pos += name[0].length;
    skipSpace(parser);
    if (peek(parser) === '(') {
      parser.pos++;
      if (name[0] === 'if') return parseConditional(parser);
      const fn = FUNCTIONS[name[0]];
      if (!fn && parser.dead === 0) {
        throw new Error(`expression "${parser.text}": unknown function ${name[0]}`);
      }
      const args = [parseComparison(parser)];
      skipSpace(parser);
      while (peek(parser) === ',') {
        parser.pos++;
        args.push(parseComparison(parser));
        skipSpace(parser);
      }
      if (peek(parser) !== ')') throw new Error(`expression "${parser.text}": missing )`);
      parser.pos++;
      if (parser.dead > 0 || !fn) return plain(0);
      return applyFunction(parser, name[0], fn, args);
    }
    if (name[0] === 'pi') return plain(Math.PI);
    const value = parser.values.get(name[0]);
    if (value === undefined) {
      if (parser.dead > 0) return plain(0);
      throw new Error(`expression "${parser.text}": unknown parameter ${name[0]}`);
    }
    return plain(value);
  }
  throw new Error(`expression "${parser.text}": unexpected "${char || 'end of input'}"`);
}

/** `if(cond, then, else)` — only the taken branch evaluates. The
 * opening parenthesis is already consumed. */
function parseConditional(parser: Parser): Quantity {
  const condition = parseComparison(parser);
  skipSpace(parser);
  if (peek(parser) !== ',') throw new Error(`expression "${parser.text}": if needs 3 arguments`);
  parser.pos++;
  const takeThen = parser.dead > 0 ? false : condition.value !== 0;
  if (!takeThen) parser.dead++;
  const thenValue = parseComparison(parser);
  if (!takeThen) parser.dead--;
  skipSpace(parser);
  if (peek(parser) !== ',') throw new Error(`expression "${parser.text}": if needs 3 arguments`);
  parser.pos++;
  if (takeThen) parser.dead++;
  const elseValue = parseComparison(parser);
  if (takeThen) parser.dead--;
  skipSpace(parser);
  if (peek(parser) !== ')') throw new Error(`expression "${parser.text}": missing )`);
  parser.pos++;
  return takeThen ? thenValue : elseValue;
}

function applyFunction(
  parser: Parser,
  name: string,
  fn: (...args: number[]) => number,
  args: Quantity[],
): Quantity {
  if (name === 'sin' || name === 'cos' || name === 'tan') {
    if (args[0]?.length !== 0) {
      throw new Error(
        `expression "${parser.text}": ${name} expects an angle, got ${dimensionName(args[0]!)}`,
      );
    }
    return plain(fn(args[0]!.value));
  }
  if (name === 'sqrt') {
    return {
      value: fn(args[0]!.value),
      length: (args[0]?.length ?? 0) / 2,
      angle: (args[0]?.angle ?? 0) / 2,
    };
  }
  if (name === 'min' || name === 'max') {
    const dimension = args.reduce((acc, arg) => requireCompatible(parser, acc, arg, name));
    return { ...dimension, value: fn(...args.map((arg) => arg.value)) };
  }
  return { ...args[0]!, value: fn(...args.map((arg) => arg.value)) };
}

/** Evaluate one parameter expression against resolved parameter values. */
export function evaluateCadExpression(text: string, values: ReadonlyMap<string, number>): number {
  const parser: Parser = { text, pos: 0, values, dead: 0 };
  const value = parseComparison(parser);
  skipSpace(parser);
  if (parser.pos !== text.length) {
    throw new Error(`expression "${text}": trailing "${text.slice(parser.pos)}"`);
  }
  if (!Number.isFinite(value.value)) throw new Error(`expression "${text}": result is not finite`);
  return value.value;
}

/** Parameter names an expression references (for cycle detection). */
export function cadExpressionDependencies(text: string): string[] {
  const names = new Set<string>();
  for (const match of text.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) {
    const name = match[0];
    if (name === 'pi' || name === 'if' || name in FUNCTIONS || name in UNIT_SUFFIXES) continue;
    names.add(name);
  }
  return [...names];
}
