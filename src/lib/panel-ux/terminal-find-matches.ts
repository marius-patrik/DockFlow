export interface TerminalFindMatch {
  line: number;
  column: number;
  length: number;
}

/** All case-insensitive matches of `query` across terminal buffer lines. */
export function terminalFindMatches(lines: readonly string[], query: string): TerminalFindMatch[] {
  const needle = query.toLowerCase();
  if (!needle) return [];
  const matches: TerminalFindMatch[] = [];
  lines.forEach((text, line) => {
    const haystack = text.toLowerCase();
    let from = 0;
    for (;;) {
      const column = haystack.indexOf(needle, from);
      if (column < 0) break;
      matches.push({ line, column, length: query.length });
      from = column + Math.max(1, needle.length);
    }
  });
  return matches;
}
