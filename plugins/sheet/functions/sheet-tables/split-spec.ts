/** Split a bracket spec on top-level ',' or ':' separators. */
export function splitSpec(inner: string): { parts: string[]; separator: string } {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  let separator = '';
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i] as string;
    if (ch === "'" && i + 1 < inner.length && "[]@#'".includes(inner[i + 1] as string)) {
      current += ch + inner[i + 1];
      i++;
      continue;
    }
    if (ch === '[') depth++;
    if (ch === ']') depth--;
    if (depth === 0 && (ch === ',' || ch === ':')) {
      parts.push(current);
      separator = ch;
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return { parts: parts.map((p) => p.trim()), separator };
}
