import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { normalizePrintPresets } from './normalize-print-presets';
import type { PrintPreset } from './print-system';

export function importPrintPresets(json: string): PrintPreset[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (Array.isArray(parsed)) return normalizePrintPresets(parsed);
    if (typeof parsed === 'object' && parsed !== null)
      return normalizePrintPresets((parsed as Record<string, unknown>).presets);
  } catch (error) {
    ignoreCaughtError(
      'import print presets',
      error,
      'a non-JSON preset file imports as no presets',
    );
    return [];
  }
  return [];
}
