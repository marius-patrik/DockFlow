import type { Schematic } from '../schematic';

export function fileUseCounts(root: Schematic): Map<string, number> {
  const counts = new Map<string, number>();
  const seen = new Set<Schematic>();
  const walk = (sheet: Schematic) => {
    if (seen.has(sheet)) return;
    seen.add(sheet);
    for (const instance of sheet.sheets) {
      counts.set(instance.file, (counts.get(instance.file) ?? 0) + 1);
      const sub = sheet.subsheets[instance.file];
      if (sub) walk(sub);
    }
  };
  walk(root);
  return counts;
}
