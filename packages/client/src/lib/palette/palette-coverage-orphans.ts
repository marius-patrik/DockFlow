/** One feature as the palette can reach it: stable id + search text. */
export interface PaletteCoverageEntry {
  id: string;
  /** Visible label; empty means the palette shows a blank row. */
  label: string;
  /** Extra search synonyms beyond the label. */
  aliases: string;
}

/**
 * Palette coverage audit (UX §2): a feature is an orphan when the
 * palette cannot surface it — no label to match or show, no aliases
 * for the words people actually type, or a duplicated id shadowing
 * another entry. Returns the orphan ids in entry order.
 */
export function paletteCoverageOrphans(entries: PaletteCoverageEntry[]): string[] {
  const seen = new Set<string>();
  const orphans: string[] = [];
  for (const entry of entries) {
    const duplicate = seen.has(entry.id);
    seen.add(entry.id);
    if (duplicate || !entry.label.trim() || !entry.aliases.trim()) {
      orphans.push(entry.id);
    }
  }
  return orphans;
}
