import type { CadAddIn, CadCustomisation } from '../cad-types';
import { CAD_WORKSPACES, MOUSE_PRESETS } from './customisation';
import { knownCommand } from './customisation-known-command';
import { defaultCustomisation } from './default-customisation';
import { normalizeAddIn } from './normalize-add-in';

const cleanIds = (ids: string[] | undefined, addIns: CadAddIn[]) =>
  [...new Set((ids ?? []).filter((id) => knownCommand(id, addIns)))].slice(0, 64);

export function normalizeCustomisation(
  input: Partial<CadCustomisation> | undefined,
): CadCustomisation {
  const base = defaultCustomisation();
  if (!input) return base;
  const addIns = (input.addIns ?? []).slice(0, 50).map(normalizeAddIn);
  const prefs = { ...base.preferences, ...(input.preferences ?? {}) };
  prefs.precision = Math.min(6, Math.max(0, Math.round(prefs.precision) || 0));
  prefs.autosaveIntervalSec = Math.min(86400, Math.max(0, prefs.autosaveIntervalSec || 0));
  prefs.snapIncrementMm = Math.min(1000, Math.max(0.001, prefs.snapIncrementMm || 1));
  prefs.angleSnapDeg = Math.min(90, Math.max(0.1, prefs.angleSnapDeg || 5));
  const toolbarPins: CadCustomisation['toolbarPins'] = {};
  for (const workspace of CAD_WORKSPACES) {
    const pins = cleanIds(input.toolbarPins?.[workspace.id], addIns);
    if (pins.length) toolbarPins[workspace.id] = pins;
  }
  const markingMenus: Record<string, string[]> = {};
  for (const [context, ids] of Object.entries(input.markingMenus ?? {}).slice(0, 32)) {
    const cleaned = cleanIds(ids, addIns);
    if (cleaned.length) markingMenus[context.slice(0, 40)] = cleaned;
  }
  return {
    toolbarPins: Object.keys(toolbarPins).length ? toolbarPins : base.toolbarPins,
    shortcutBar: cleanIds(input.shortcutBar, addIns).length
      ? cleanIds(input.shortcutBar, addIns)
      : base.shortcutBar,
    markingMenus: Object.keys(markingMenus).length ? markingMenus : base.markingMenus,
    mousePreset:
      input.mousePreset && input.mousePreset in MOUSE_PRESETS ? input.mousePreset : 'fusion',
    preferences: prefs,
    addIns,
    macro: (input.macro ?? []).slice(0, 1000),
    macroRecording: Boolean(input.macroRecording),
  };
}
