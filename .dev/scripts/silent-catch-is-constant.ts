import type { Token } from './merge-artefacts';

/** Constant-fallback expression over tokens[from..to): null, [], {ok:false}, … */
export function isConstant(tokens: Token[], from: number, to: number): boolean {
  let i = from;
  const parse = (): boolean => {
    const t = tokens[i];
    if (!t || i >= to) return false;
    if (t.kind === 'string' || t.kind === 'number') {
      i += 1;
      return true;
    }
    if (t.kind === 'id') {
      if (['null', 'undefined', 'true', 'false', 'NaN'].includes(t.value)) {
        i += 1;
        return true;
      }
      return false;
    }
    if (t.value === '-' || t.value === '+' || t.value === 'void') {
      i += 1;
      return parse();
    }
    if (t.value === '(') {
      i += 1;
      if (!parse()) return false;
      if (tokens[i]?.value !== ')') return false;
      i += 1;
      return true;
    }
    if (t.value === '[') {
      i += 1;
      while (tokens[i]?.value !== ']') {
        if (!parse()) return false;
        if (tokens[i]?.value === ',') i += 1;
        else if (tokens[i]?.value !== ']') return false;
        if (i >= to) return false;
      }
      i += 1;
      return true;
    }
    if (t.value === '{') {
      i += 1;
      while (tokens[i]?.value !== '}') {
        // key (id/string/number) ':' constant — shorthand/spread is not constant
        const key = tokens[i];
        if (!key || (key.kind !== 'id' && key.kind !== 'string' && key.kind !== 'number')) {
          return false;
        }
        i += 1;
        if (tokens[i]?.value !== ':') return false;
        i += 1;
        if (!parse()) return false;
        if (tokens[i]?.value === ',') i += 1;
        else if (tokens[i]?.value !== '}') return false;
        if (i >= to) return false;
      }
      i += 1;
      return true;
    }
    return false;
  };
  if (!parse()) return false;
  // Trailing `as const` / `satisfies …` does not change constancy.
  if (tokens[i]?.value === 'as' || tokens[i]?.value === 'satisfies') return true;
  return i === to;
}
