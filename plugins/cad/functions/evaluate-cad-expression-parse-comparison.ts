import type { Parser, Quantity } from './evaluate-cad-expression';
import { parseExpression } from './evaluate-cad-expression-parse-expression';
import { peek } from './evaluate-cad-expression-peek';
import { plain } from './evaluate-cad-expression-plain';
import { requireCompatible } from './evaluate-cad-expression-require-compatible';
import { skipSpace } from './evaluate-cad-expression-skip-space';

export function parseComparison(parser: Parser): Quantity {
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
