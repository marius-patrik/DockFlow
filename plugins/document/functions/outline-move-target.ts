import type { OutlineEntry } from './view';

/** Index a block moves to for outline move up/down (swaps whole subtree). */
export function outlineMoveTarget(
  entries: OutlineEntry[],
  index: number,
  direction: -1 | 1,
): { from: number; to: number; insertAt: number } | null {
  const entry = entries[index];
  if (!entry) return null;
  const subtreeEnd = (start: number) => {
    const level = entries[start]?.level ?? 0;
    let end = start + 1;
    while (end < entries.length) {
      const next = entries[end];
      if (!next || (level > 0 && next.level > 0 && next.level <= level)) break;
      if (level === 0) break;
      end += 1;
    }
    return end;
  };
  const end = subtreeEnd(index);
  if (direction === -1) {
    if (index === 0) return null;
    let prev = index - 1;
    while (prev > 0 && (entries[prev]?.level ?? 0) > (entry.level || 10)) prev -= 1;
    return { from: index, to: end, insertAt: prev };
  }
  if (end >= entries.length) return null;
  const nextEnd = subtreeEnd(end);
  return { from: index, to: end, insertAt: nextEnd - (end - index) };
}
