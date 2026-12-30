import type { VectorDocument } from './model';
import { type PrintSettings, resolvePrintSettings, separations } from './prepress';
import { PROCESS_ANGLES, type ScreeningRow } from './print-system';

/** Per-plate screening table (§21 Output): standard process angles plus
 * the user offset, spots fanned from 45°. The RIP applies the table;
 * Dockflow reports it with the separations plan. */
export function screeningTable(doc: VectorDocument, input: PrintSettings): ScreeningRow[] {
  const settings = resolvePrintSettings(input);
  const sep = separations(doc, { convertSpotToProcess: settings.convertSpotToProcess });
  let spotIndex = 0;
  return sep.plates.map((plate) => {
    const base =
      plate.kind === 'process' ? (PROCESS_ANGLES[plate.name] ?? 45) : 45 + spotIndex++ * 15;
    return {
      plate: plate.name,
      kind: plate.kind,
      frequencyLpi: settings.screening.frequencyLpi,
      angle: (((base + settings.screening.angleOffset) % 180) + 180) % 180,
      spotFunction: settings.screening.spotFunction,
      resolutionDpi: settings.screening.resolutionDpi,
      mode: settings.screening.mode,
    };
  });
}
