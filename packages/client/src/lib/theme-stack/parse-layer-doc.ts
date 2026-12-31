import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { isRecord } from './is-record';
import { parseKeybindingOverrides } from './parse-keybinding-overrides';
import { parseKeybindingWhenClauses } from './parse-keybinding-when-clauses';
import type { ThemeLayerDoc, ThemeLayerKind } from './part-01';
import { MANAGED } from './part-02';

export function parseLayerDoc(raw: unknown, kind: ThemeLayerKind): ThemeLayerDoc | null {
  if (!isRecord(raw) || !isRecord(raw.settings)) return null;
  const settings: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(migrateSettingKeys(raw.settings))) {
    if (!MANAGED.has(key)) continue;
    settings[key] =
      key === 'keybindings.overrides'
        ? parseKeybindingOverrides(value)
        : key === 'keybindings.whenClauses'
          ? parseKeybindingWhenClauses(value)
          : value;
  }
  const doc: ThemeLayerDoc = {
    kind,
    label: typeof raw.label === 'string' && raw.label ? raw.label : kind,
    settings,
  };
  if (kind === 'layout') {
    if (raw.root !== undefined) doc.root = raw.root;
    if (isRecord(raw.patch)) doc.patch = raw.patch;
    if (raw.detached !== undefined) doc.detached = raw.detached;
  }
  return doc;
}
