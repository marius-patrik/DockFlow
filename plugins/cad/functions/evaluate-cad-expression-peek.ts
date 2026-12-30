import type { Parser } from './evaluate-cad-expression';

export function peek(parser: Parser): string {
  return parser.text[parser.pos] ?? '';
}
