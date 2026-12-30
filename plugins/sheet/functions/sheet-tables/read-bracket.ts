/** Read a [...] group starting at `at` (which points at '['). */
export function readBracket(src: string, at: number): { inner: string; end: number } | null {
  let depth = 0;
  for (let i = at; i < src.length; i++) {
    const ch = src[i] as string;
    if (ch === "'" && i + 1 < src.length && "[]@#'".includes(src[i + 1] as string)) {
      i++;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return { inner: src.slice(at + 1, i), end: i + 1 };
    }
  }
  return null;
}
