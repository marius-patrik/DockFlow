import type { Parser, Quantity } from './evaluate-cad-expression';
import { parseAtom } from './evaluate-cad-expression-parse-atom';
import { peek } from './evaluate-cad-expression-peek';
import { plain } from './evaluate-cad-expression-plain';
import { skipSpace } from './evaluate-cad-expression-skip-space';

export function parseUnary(parser: Parser): Quantity {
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
