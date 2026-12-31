import { SPECIAL_CLASSES, WILDCARD_SIMPLE } from '@dockflow/lib/document/find-replace';
import { escapeRegExp } from '@dockflow/lib/document/find-replace-escape-reg-exp';

/** [abc] / [!abc] / [a-z] set at `index`, or null when unclosed. */
function readWildcardSet(pattern: string, index: number): { source: string; end: number } | null {
  const close = pattern.indexOf(']', index + 1);
  if (close === -1) return null;
  let set = pattern.slice(index + 1, close);
  const negate = set.startsWith('!');
  if (negate) set = set.slice(1);
  return {
    source: `[${negate ? '^' : ''}${set.replace(/\\/g, '\\\\')}]`,
    end: close,
  };
}

/** {n} / {n,} / {n,m} repeat count at `index`, or null. */
function readWildcardRepeat(
  pattern: string,
  index: number,
): { source: string; end: number } | null {
  const close = pattern.indexOf('}', index + 1);
  const body = close === -1 ? '' : pattern.slice(index + 1, close);
  if (!/^\d+(,\d*)?$/.test(body)) return null;
  return { source: `{${body}}`, end: close };
}

export function wildcardToRegExpSource(pattern: string): string {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i] as string;
    const next = pattern[i + 1];
    const bracket =
      ch === '[' ? readWildcardSet(pattern, i) : ch === '{' ? readWildcardRepeat(pattern, i) : null;
    if (ch === '\\' && next !== undefined) {
      out += escapeRegExp(next);
      i++;
    } else if (ch === '^' && next !== undefined && SPECIAL_CLASSES[next]) {
      out += SPECIAL_CLASSES[next];
      i++;
    } else if (bracket) {
      out += bracket.source;
      i = bracket.end;
    } else {
      out += WILDCARD_SIMPLE[ch] ?? escapeRegExp(ch);
    }
  }
  return out;
}
