export function rangeChars(from: number, to: number, exclude: number[] = []): string[] {
  const chars: string[] = [];
  for (let cp = from; cp <= to; cp += 1) {
    if (!exclude.includes(cp)) chars.push(String.fromCodePoint(cp));
  }
  return chars;
}
