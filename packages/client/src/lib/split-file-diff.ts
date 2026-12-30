import type { DiffHunk, FileDiff } from './diff-hunks';

/** Split one file's unified diff into preamble + hunks. */
export function splitFileDiff(diff: string): FileDiff {
  const preamble: string[] = [];
  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('@@ ')) {
      current = { header: line, lines: [], additions: 0, deletions: 0 };
      hunks.push(current);
    } else if (current) {
      if (line.startsWith('diff --git ')) {
        current = null;
        preamble.push(line);
      } else {
        current.lines.push(line);
        if (line.startsWith('+') && !line.startsWith('+++')) current.additions += 1;
        if (line.startsWith('-') && !line.startsWith('---')) current.deletions += 1;
      }
    } else if (line) {
      preamble.push(line);
    }
  }
  // Trailing empty line from the final newline is not hunk content.
  for (const hunk of hunks) {
    while (hunk.lines.length > 0 && hunk.lines[hunk.lines.length - 1] === '') hunk.lines.pop();
  }
  return { preamble, hunks };
}
