import { normalizePrintPresets } from './normalize-print-presets';
import type { PrintPreset } from './print-system';

/** Export presets as a JSON envelope; import strict-normalises (§21). */
export function exportPrintPresets(presets: PrintPreset[]): string {
  return JSON.stringify(
    { kind: 'dockflow-print-presets', version: 1, presets: normalizePrintPresets(presets) },
    null,
    2,
  );
}
