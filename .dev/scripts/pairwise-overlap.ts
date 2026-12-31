import { isHotFile } from './is-hot-file';
import type { PairOverlap } from './merge-forecast';

export function pairwiseOverlap(branches: { branch: string; files: string[] }[]): PairOverlap[] {
  const pairs: PairOverlap[] = [];
  for (let i = 0; i < branches.length; i++) {
    for (let j = i + 1; j < branches.length; j++) {
      const a = branches[i];
      const b = branches[j];
      if (!a || !b) continue;
      const bSet = new Set(b.files);
      const files = [...new Set(a.files.filter((f) => bSet.has(f) && !isHotFile(f)))].sort();
      if (files.length > 0) pairs.push({ a: a.branch, b: b.branch, files });
    }
  }
  return pairs.sort((x, y) => y.files.length - x.files.length || x.a.localeCompare(y.a));
}
