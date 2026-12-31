import { FUNCTIONS, type NumericExpressionResult, UNIT_FACTORS } from './input-catalogue';

/** Safe recursive-descent evaluator for numeric fields: arithmetic,
 * ^ power, whitelisted functions, pi/e, length/angle units, and the
 * driver `#` prefix. Never eval; throws with a plain reason. */
export function evaluateNumericExpression(source: string): NumericExpressionResult {
  let text = source.trim();
  const isDriver = text.startsWith('#');
  if (isDriver) text = text.slice(1).trim();
  if (!text || text.length > 200) throw new Error('Empty numeric expression');
  let unit = '';
  let trailingFactor = 1;
  const unitMatch = /\s(mm|cm|km|in|ft|deg|rad|m)\s*$/.exec(text);
  if (unitMatch && /[)\d]$/.test(text.slice(0, unitMatch.index).trimEnd())) {
    unit = unitMatch[1] ?? '';
    trailingFactor = UNIT_FACTORS[unit] ?? 1;
    text = text.slice(0, unitMatch.index).trim();
  }
  let pos = 0;
  const peek = () => text[pos] ?? '';
  const skipSpace = () => {
    while (text[pos] === ' ') pos += 1;
  };
  const parseExpression = (): number => {
    let value = parseTerm();
    for (;;) {
      skipSpace();
      if (peek() === '+') {
        pos += 1;
        value += parseTerm();
      } else if (peek() === '-') {
        pos += 1;
        value -= parseTerm();
      } else return value;
    }
  };
  const parseTerm = (): number => {
    let value = parsePower();
    for (;;) {
      skipSpace();
      if (peek() === '*') {
        pos += 1;
        value *= parsePower();
      } else if (peek() === '/') {
        pos += 1;
        const divisor = parsePower();
        if (divisor === 0) throw new Error('Division by zero');
        value /= divisor;
      } else if (peek() === '%') {
        pos += 1;
        value %= parsePower();
      } else return value;
    }
  };
  const parsePower = (): number => {
    const base = parseUnary();
    skipSpace();
    if (peek() === '^') {
      pos += 1;
      return base ** parsePower();
    }
    return base;
  };
  const parseUnary = (): number => {
    skipSpace();
    if (peek() === '-') {
      pos += 1;
      return -parseUnary();
    }
    if (peek() === '+') {
      pos += 1;
      return parseUnary();
    }
    return parseAtom();
  };
  const parseAtom = (): number => {
    skipSpace();
    if (peek() === '(') {
      pos += 1;
      const value = parseExpression();
      skipSpace();
      if (peek() !== ')') throw new Error('Missing closing parenthesis');
      pos += 1;
      return value;
    }
    const numberMatch = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?/i.exec(text.slice(pos));
    if (numberMatch) {
      pos += numberMatch[0].length;
      const inlineUnit = /^(mm|cm|km|in|ft|deg|rad|m)\b/.exec(text.slice(pos));
      if (inlineUnit) {
        pos += inlineUnit[0].length;
        if (!unit) unit = inlineUnit[1] ?? '';
        return Number(numberMatch[0]) * (UNIT_FACTORS[inlineUnit[1] ?? ''] ?? 1);
      }
      return Number(numberMatch[0]);
    }
    const nameMatch = /^[a-z]+/i.exec(text.slice(pos));
    if (nameMatch) {
      const name = nameMatch[0].toLowerCase();
      pos += nameMatch[0].length;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      const fn = FUNCTIONS[name];
      if (!fn) throw new Error(`Unknown name in expression: ${name}`);
      skipSpace();
      if (peek() !== '(') throw new Error(`Function ${name} needs parentheses`);
      pos += 1;
      const args: number[] = [parseExpression()];
      skipSpace();
      while (peek() === ',') {
        pos += 1;
        args.push(parseExpression());
        skipSpace();
      }
      if (peek() !== ')') throw new Error('Missing closing parenthesis');
      pos += 1;
      return fn(...args);
    }
    throw new Error(`Unexpected character in expression: ${peek() || 'end'}`);
  };
  const value = parseExpression() * trailingFactor;
  skipSpace();
  if (pos < text.length) throw new Error(`Trailing input in expression: ${text.slice(pos)}`);
  if (!Number.isFinite(value)) throw new Error('Expression result is not finite');
  return { value, isDriver, unit };
}
