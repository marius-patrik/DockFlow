import type { Parser, Quantity } from './evaluate-cad-expression';
import { parseComparison } from './evaluate-cad-expression-parse-comparison';
import { peek } from './evaluate-cad-expression-peek';
import { skipSpace } from './evaluate-cad-expression-skip-space';

/** `if(cond, then, else)` — only the taken branch evaluates. The
 * opening parenthesis is already consumed. */
export function parseConditional(parser: Parser): Quantity {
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
