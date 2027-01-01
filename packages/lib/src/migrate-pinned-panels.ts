import { legacySettingsPanelTarget } from './settings-app';

/**
 * Migrate a persisted pinned-panel list after panel merges: the legacy
 * Code panel (`editor`) becomes the Code app (`code`), and the legacy
 * Appearance / Layout editor panels become the one Settings app
 * (settings-app.ts). Duplicates collapse, order is preserved,
 * non-string entries drop.
 */
export function migratePinnedPanels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const migrated: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const id =
      entry === 'editor' ? 'code' : (legacySettingsPanelTarget(entry)?.panelId ?? entry);
    if (!migrated.includes(id)) migrated.push(id);
  }
  return migrated;
}
