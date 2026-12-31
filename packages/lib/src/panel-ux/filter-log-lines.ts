/**
 * Actions log search (UX §20 GitHub, TODO row 59): case-insensitive
 * line filter that keeps two context lines around every match, so a
 * hit reads with the step output that produced it instead of as an
 * orphan line. Line numbers are the log's own (1-based); a gap row
 * (number 0) marks where non-matching stretches were elided.
 */
export interface FilteredLogLine {
  number: number;
  text: string;
  match: boolean;
}

export interface FilteredLog {
  lines: FilteredLogLine[];
  matchCount: number;
  totalLines: number;
}

export function filterLogLines(text: string, query: string, context = 2): FilteredLog {
  const all = text.split('\n');
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return {
      lines: all.map((line, index) => ({ number: index + 1, text: line, match: false })),
      matchCount: 0,
      totalLines: all.length,
    };
  }
  const keep = new Set<number>();
  let matchCount = 0;
  all.forEach((line, index) => {
    if (!line.toLowerCase().includes(needle)) return;
    matchCount += 1;
    for (let at = index - context; at <= index + context; at += 1) {
      if (at >= 0 && at < all.length) keep.add(at);
    }
  });
  const lines: FilteredLogLine[] = [];
  let previous = -2;
  for (const index of [...keep].sort((a, b) => a - b)) {
    if (index > previous + 1 && lines.length > 0) {
      lines.push({ number: 0, text: '…', match: false });
    }
    lines.push({
      number: index + 1,
      text: all[index] ?? '',
      match: (all[index] ?? '').toLowerCase().includes(needle),
    });
    previous = index;
  }
  return { lines, matchCount, totalLines: all.length };
}
