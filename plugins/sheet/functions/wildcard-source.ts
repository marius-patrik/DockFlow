function escapeRegExp(ch: string): string {
  return /[.*+?^${}()|[\]\\]/.test(ch) ? `\\${ch}` : ch;
}

/** Excel wildcard pattern (* ? with ~ escapes) to RegExp source. */
export function wildcardSource(query: string): string {
  let out = '';
  for (let i = 0; i < query.length; i++) {
    const ch = query[i] ?? '';
    if (ch === '~' && i + 1 < query.length && '*?~'.includes(query[i + 1] ?? '')) {
      out += escapeRegExp(query[i + 1] ?? '');
      i++;
    } else if (ch === '*') out += '.*';
    else if (ch === '?') out += '.';
    else out += escapeRegExp(ch);
  }
  return out;
}
