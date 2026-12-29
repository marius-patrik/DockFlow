/**
 * Migrate a persisted pinned-panel list after the Document + Code merge:
 * the legacy Code panel (`editor`) becomes the unified Document app,
 * duplicates collapse, order is preserved, non-string entries drop.
 */
export function migratePinnedPanels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const migrated: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const id = entry === 'editor' ? 'document' : entry;
    if (!migrated.includes(id)) migrated.push(id);
  }
  return migrated;
}
