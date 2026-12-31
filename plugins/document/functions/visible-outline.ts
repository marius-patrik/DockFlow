import type { OutlineEntry } from './view';

/** Entries visible in outline view given show-levels + collapsed headings. */
export function visibleOutline(
  entries: OutlineEntry[],
  showLevels: number,
  collapsed: ReadonlySet<number> = new Set(),
): OutlineEntry[] {
  const out: OutlineEntry[] = [];
  let hideBelow = Number.POSITIVE_INFINITY;
  for (const entry of entries) {
    if (entry.level > 0 && entry.level <= hideBelow) hideBelow = Number.POSITIVE_INFINITY;
    if (hideBelow !== Number.POSITIVE_INFINITY) continue;
    if (entry.level === 0 || entry.level <= showLevels) out.push(entry);
    if (collapsed.has(entry.index) && entry.level > 0) hideBelow = entry.level;
  }
  return out;
}
