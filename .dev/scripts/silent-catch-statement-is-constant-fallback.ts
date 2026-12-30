import type { Token } from './merge-artefacts';
import { isConstant } from './silent-catch-is-constant';

export function statementIsConstantFallback(tokens: Token[], from: number, to: number): boolean {
  const first = tokens[from]?.value;
  if (first === 'return') {
    return from + 1 === to || isConstant(tokens, from + 1, to);
  }
  // assignment of a constant: x = null, state.value = []
  let depth = 0;
  for (let i = from; i < to; i += 1) {
    const v = tokens[i]?.value ?? '';
    if (['(', '[', '{'].includes(v)) depth += 1;
    else if ([')', ']', '}'].includes(v)) depth -= 1;
    else if (depth === 0 && ['=', '+=', '-=', '*=', '/=', '%='].includes(v)) {
      return isConstant(tokens, i + 1, to);
    }
  }
  return isConstant(tokens, from, to);
}
