import type { KeepOptions } from './model';

/** Keep options: lines to push to next frame to satisfy widow/orphan/keep. */
export function keepPushCount(
  totalLines: number,
  linesInFrame: number,
  keep: KeepOptions,
  isLastParagraph: boolean,
): number {
  if (linesInFrame >= totalLines) return 0;
  let push = 0;
  const remaining = totalLines - linesInFrame;
  if (remaining < keep.widowControl) push = Math.max(push, keep.widowControl - remaining);
  if (linesInFrame < keep.orphanControl) push = Math.max(push, linesInFrame);
  if (keep.keepLinesTogether && !isLastParagraph) push = Math.max(push, linesInFrame);
  if (keep.keepWithNext > 0 && remaining <= keep.keepWithNext) push = Math.max(push, 1);
  return Math.min(push, linesInFrame);
}
