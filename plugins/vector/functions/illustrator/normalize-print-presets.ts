import { normalizePrintSettings } from './normalize-print-settings';
import { MAX_PRESETS, type PrintPreset } from './print-system';

/** Junk-tolerant preset list normalisation (stored/imported JSON). */
export function normalizePrintPresets(input: unknown): PrintPreset[] {
  if (!Array.isArray(input)) return [];
  const presets: PrintPreset[] = [];
  const seen = new Set<string>();
  for (const entry of input.slice(0, MAX_PRESETS)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const raw = entry as Record<string, unknown>;
    const name =
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 100) : '';
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    presets.push({
      id:
        typeof raw.id === 'string' && raw.id
          ? raw.id.slice(0, 100)
          : `preset-${presets.length + 1}`,
      name,
      settings: normalizePrintSettings(raw.settings),
    });
  }
  return presets;
}
