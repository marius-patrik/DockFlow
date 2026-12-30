import type { Parser, Quantity } from './evaluate-cad-expression';
import { parseUnary } from './evaluate-cad-expression-parse-unary';
import { peek } from './evaluate-cad-expression-peek';
import { plain } from './evaluate-cad-expression-plain';
import { skipSpace } from './evaluate-cad-expression-skip-space';

export function parsePower(parser: Parser): Quantity {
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
