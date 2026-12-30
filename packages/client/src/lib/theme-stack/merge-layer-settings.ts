import { mergeContextMenuConfigs } from '@/lib/merge-context-menu-configs';
import { migrateThemeVars } from '@/lib/migrate-theme-vars';
import { parseContextMenuConfig } from '@/lib/parse-context-menu-config';
import { isRecord } from './is-record';
import { parseKeybindingOverrides } from './parse-keybinding-overrides';
import { parseKeybindingWhenClauses } from './parse-keybinding-when-clauses';
import { MANAGED } from './part-02';

/** Merge one layer's settings into an accumulator (per-key, themeVars deep). */
export function mergeLayerSettings(
  target: Record<string, unknown>,
  settings: Record<string, unknown>,
): void {
  for (const [key, value] of Object.entries(settings)) {
    if (!MANAGED.has(key)) continue;
    if (key === 'appearance.themeVars' && isRecord(value)) {
      const current = isRecord(target[key]) ? target[key] : {};
      const merged: Record<string, unknown> = { ...current };
      for (const mode of ['dark', 'light'] as const) {
        if (isRecord(value[mode])) {
          const vars: Record<string, string> = {};
          for (const source of [current[mode], value[mode]]) {
            if (!isRecord(source)) continue;
            for (const [name, entry] of Object.entries(source)) {
              if (typeof entry === 'string') vars[name] = entry;
            }
          }
          merged[mode] = migrateThemeVars(vars);
        }
      }
      if (typeof value.preset === 'string') merged.preset = value.preset;
      target[key] = merged;
    } else if (key === 'general.contextMenu' && isRecord(value)) {
      target[key] = mergeContextMenuConfigs(
        parseContextMenuConfig(target[key]),
        parseContextMenuConfig(value),
      );
    } else if (key === 'keybindings.overrides' || key === 'keybindings.whenClauses') {
      const parse =
        key === 'keybindings.overrides' ? parseKeybindingOverrides : parseKeybindingWhenClauses;
      target[key] = { ...parse(target[key]), ...parse(value) };
    } else if (
      (key === 'appearance.panelIconMappings' || key === 'appearance.fileIconMappings') &&
      isRecord(value)
    ) {
      target[key] = { ...(isRecord(target[key]) ? target[key] : {}), ...value };
    } else {
      target[key] = value;
    }
  }
}
