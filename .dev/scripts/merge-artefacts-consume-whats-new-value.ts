import type { AddFinding, Token } from './merge-artefacts';

/** Consume one entry value at tokens[i]; returns the next index. */
export function consumeWhatsNewValue(
  tokens: Token[],
  i: number,
  key: Token,
  entryIndex: number,
  seen: Map<string, Token>,
  add: AddFinding,
): number {
  const value = tokens[i];
  if (value?.value === '{') {
    // Nested target object: consume to its matching brace.
    let depth = 0;
    while (i < tokens.length) {
      if (tokens[i]!.value === '{') depth++;
      else if (tokens[i]!.value === '}' && --depth === 0) {
        i++;
        break;
      }
      i++;
    }
    seen.set(key.value, key);
    return i;
  }
  if (value?.kind !== 'string') {
    add(
      'whats-new-fused-entry',
      value?.line ?? key.line,
      `entry ${entryIndex}: '${key.value}' value is not a string/object literal`,
    );
    return value ? i + 1 : i;
  }
  seen.set(key.value, value);
  if (key.value === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value.value))
    add(
      'whats-new-bad-date',
      value.line,
      `entry ${entryIndex}: date '${value.value}' is not YYYY-MM-DD`,
    );
  if ((key.value === 'title' || key.value === 'surface') && value.value.trim() === '')
    add('whats-new-empty-field', value.line, `entry ${entryIndex}: empty '${key.value}'`);
  return i + 1;
}
