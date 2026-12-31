import type { Parser } from './evaluate-cad-expression';
import { peek } from './evaluate-cad-expression-peek';

export function skipSpace(parser: Parser): void {
  while (peek(parser) === ' ' || peek(parser) === '\t') parser.pos++;
}
