/** Read a `{…}` group (or single token) starting at `index`. */
export function readGroup(source: string, index: number): { text: string; next: number } {
  let i = index;
  while (source[i] === ' ') i += 1;
  if (source[i] !== '{') {
    return { text: source[i] ?? '', next: Math.min(i + 1, source.length) };
  }
  let depth = 0;
  const start = i + 1;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return { text: source.slice(start, i), next: i + 1 };
    }
  }
  return { text: source.slice(start), next: source.length };
}
