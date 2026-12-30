import type { Parser, Quantity } from './evaluate-cad-expression';
import { parsePower } from './evaluate-cad-expression-parse-power';
import { peek } from './evaluate-cad-expression-peek';
import { plain } from './evaluate-cad-expression-plain';
import { requireCompatible } from './evaluate-cad-expression-require-compatible';
import { skipSpace } from './evaluate-cad-expression-skip-space';

export function parseTerm(parser: Parser): Quantity {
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
