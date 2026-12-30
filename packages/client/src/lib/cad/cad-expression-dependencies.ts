import { FUNCTIONS, UNIT_SUFFIXES } from './evaluate-cad-expression';

/** Parameter names an expression references (for cycle detection). */
export function cadExpressionDependencies(text: string): string[] {
  const names = new Set<string>();
  for (const match of text.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) {
    const name = match[0];
    if (name === 'pi' || name === 'if' || name in FUNCTIONS || name in UNIT_SUFFIXES) continue;
    names.add(name);
  }
  return [...names];
}
