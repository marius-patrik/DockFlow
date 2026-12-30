export function prefixPositions(
  map: Map<string, number[]>,
  sortedTokens: string[],
  term: string,
  into: Set<number>,
): void {
  let lo = 0;
  let hi = sortedTokens.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((sortedTokens[mid] as string) < term) lo = mid + 1;
    else hi = mid;
  }
  for (let at = lo; at < sortedTokens.length; at++) {
    const token = sortedTokens[at] as string;
    if (!token.startsWith(term)) break;
    for (const position of map.get(token) ?? []) into.add(position);
  }
}
