import { normalizePrintPresets } from './normalize-print-presets';
import type { PrintPreset } from './print-system';

export function deletePrintPreset(presets: PrintPreset[], name: string): PrintPreset[] {
  return normalizePrintPresets(
    presets.filter((p) => p.name.toLowerCase() !== name.trim().toLowerCase()),
  );
}
