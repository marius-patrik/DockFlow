import { normalizePrintPresets } from './normalize-print-presets';
import { normalizePrintSettings } from './normalize-print-settings';
import type { PrintSettings } from './prepress';
import type { PrintPreset } from './print-system';

/** Save (insert or replace by name) a print preset (§21). */
export function upsertPrintPreset(
  presets: PrintPreset[],
  name: string,
  settings: PrintSettings,
): PrintPreset[] {
  const trimmed = name.trim().slice(0, 100);
  if (!trimmed) return normalizePrintPresets(presets);
  const existing = presets.find((p) => p.name.toLowerCase() === trimmed.toLowerCase());
  const preset: PrintPreset = {
    id: existing?.id ?? `preset-${Date.now().toString(36)}`,
    name: trimmed,
    settings: normalizePrintSettings(settings),
  };
  return normalizePrintPresets([
    preset,
    ...presets.filter((p) => p.name.toLowerCase() !== trimmed.toLowerCase()),
  ]);
}
