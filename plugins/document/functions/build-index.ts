import { foldText } from './fold-text';
import type { IndexEntry, IndexMark } from './references';

export function buildIndex(marks: IndexMark[]): IndexEntry[] {
  const byMain = new Map<string, IndexEntry>();
  for (const mark of marks) {
    let entry = byMain.get(foldText(mark.main));
    if (!entry) {
      entry = { main: mark.main, subentries: [], count: 0, crossReference: '' };
      byMain.set(foldText(mark.main), entry);
    }
    entry.count += 1;
    if (mark.crossReference) entry.crossReference = mark.crossReference;
    if (mark.sub) {
      const existing = entry.subentries.find((s) => foldText(s.sub) === foldText(mark.sub));
      if (existing) existing.count += 1;
      else entry.subentries.push({ sub: mark.sub, count: 1 });
    }
  }
  const entries = [...byMain.values()].sort((a, b) =>
    foldText(a.main).localeCompare(foldText(b.main)),
  );
  for (const entry of entries) {
    entry.subentries.sort((a, b) => foldText(a.sub).localeCompare(foldText(b.sub)));
  }
  return entries;
}
