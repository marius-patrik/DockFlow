import { UNIT_POINTS } from './transform-system';

/**
 * Evaluate a numeric entry with units: `10mm+5pt`, `(2in-3mm)/2`, `50%`
 * (percent of `base`), plain numbers are points. Returns null on junk.
 */
export function parseUnitExpression(input: string, base = 100): number | null {
  const src = input.trim().toLowerCase();
  if (!src) return null;
  let pos = 0;
  const peek = () => src[pos];
  const skip = () => {
    while (src[pos] === ' ') pos++;
  };
  function parseExpr(): number | null {
    let value = parseTerm();
    if (value === null) return null;
    for (;;) {
      skip();
      const op = peek();
      if (op !== '+' && op !== '-') return value;
      pos++;
      const rhs = parseTerm();
      if (rhs === null) return null;
      value = op === '+' ? value + rhs : value - rhs;
    }
  }
  function parseTerm(): number | null {
    let value = parseFactor();
    if (value === null) return null;
    for (;;) {
      skip();
      const op = peek();
      if (op !== '*' && op !== '/' && op !== 'x') return value;
      pos++;
      const rhs = parseFactor();
      if (rhs === null || (op === '/' && rhs === 0)) return null;
      value = op === '/' ? value / rhs : value * rhs;
    }
  }
  function parseFactor(): number | null {
    skip();
    if (peek() === '-') {
      pos++;
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (peek() === '+') {
      pos++;
      return parseFactor();
    }
    if (peek() === '(') {
      pos++;
      const v = parseExpr();
      skip();
      if (v === null || peek() !== ')') return null;
      pos++;
      return v;
    }
    const match = /^(\d*\.?\d+)\s*(pt|px|pc|mm|cm|in|"|%|deg)?/.exec(src.slice(pos));
    if (!match) return null;
    pos += match[0].length;
    const n = Number(match[1]);
    const unit = match[2];
    if (!unit || unit === 'deg') return n;
    if (unit === '%') return (n / 100) * base;
    return n * (UNIT_POINTS[unit] ?? 1);
  }
  const value = parseExpr();
  skip();
  return value !== null && pos === src.length && Number.isFinite(value) ? value : null;
}
