import type { Parser, Quantity } from './evaluate-cad-expression';
import { parseTerm } from './evaluate-cad-expression-parse-term';
import { peek } from './evaluate-cad-expression-peek';
import { requireCompatible } from './evaluate-cad-expression-require-compatible';
import { skipSpace } from './evaluate-cad-expression-skip-space';

export function parseExpression(parser: Parser): Quantity {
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
