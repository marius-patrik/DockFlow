import { OVERLAP_EXEMPT, type TipFiles } from './landing-automation';

export function colourBatches(tips: TipFiles[], count: number): TipFiles[][] {
  const colours = Math.max(1, Math.min(count, tips.length || 1));
  const fileSets = new Map(
    tips.map((t) => [t.branch, new Set(t.files.filter((f) => !OVERLAP_EXEMPT.test(f)))]),
  );
  const degree = (t: TipFiles) =>
    tips.filter(
      (o) =>
        o.branch !== t.branch &&
        [...(fileSets.get(t.branch) ?? [])].some((f) => fileSets.get(o.branch)?.has(f)),
    ).length;
  const ordered = [...tips].sort(
    (a, b) => degree(b) - degree(a) || b.size - a.size || a.branch.localeCompare(b.branch),
  );
  const bins: { items: TipFiles[]; total: number; files: Set<string> }[] = Array.from(
    { length: colours },
    () => ({ items: [], total: 0, files: new Set<string>() }),
  );
  for (const tip of ordered) {
    const files = fileSets.get(tip.branch) ?? new Set<string>();
    const scored = bins.map((bin, i) => ({
      i,
      conflicts: [...files].filter((f) => bin.files.has(f)).length,
      total: bin.total,
    }));
    scored.sort((a, b) => a.conflicts - b.conflicts || a.total - b.total || a.i - b.i);
    const bin = bins[scored[0]?.i ?? 0] ?? { items: [], total: 0, files: new Set<string>() };
    bin.items.push(tip);
    bin.total += tip.size;
    for (const f of files) bin.files.add(f);
  }
  return bins.map((b) => b.items).filter((b) => b.length > 0);
}
