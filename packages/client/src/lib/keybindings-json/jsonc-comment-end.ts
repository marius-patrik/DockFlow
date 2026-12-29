/**
 * If a `//` or block comment starts at `index`, return the index just
 * past it; otherwise -1. Caller guarantees `index` is outside a string.
 */
export function jsoncCommentEnd(source: string, index: number): number {
  if (source[index] !== '/') return -1;
  if (source[index + 1] === '/') {
    let end = index;
    while (end < source.length && source[end] !== '\n') end += 1;
    return end;
  }
  if (source[index + 1] === '*') {
    let end = index + 2;
    while (end < source.length && !(source[end] === '*' && source[end + 1] === '/')) end += 1;
    return Math.min(end + 2, source.length);
  }
  return -1;
}
