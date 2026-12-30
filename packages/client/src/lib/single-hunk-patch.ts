import type { FileDiff } from './diff-hunks';

/** A standalone patch carrying exactly one hunk, for `git apply`. */
export function singleHunkPatch(fileDiff: FileDiff, hunkIndex: number): string | null {
  const hunk = fileDiff.hunks[hunkIndex];
  if (!hunk || fileDiff.preamble.length === 0) return null;
  return `${[...fileDiff.preamble, hunk.header, ...hunk.lines].join('\n')}\n`;
}
