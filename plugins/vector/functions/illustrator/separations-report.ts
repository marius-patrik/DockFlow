import type { VectorDocument } from './model';
import { type PrintSettings, resolvePrintSettings, separations } from './prepress';
import { screeningTable } from './screening-table';

/** Separations plan/report (§21): plates honouring convert-spot-to-process,
 * screening table, emulsion/polarity readout (mirrored/negative plates). */
export function separationsReport(doc: VectorDocument, input: PrintSettings) {
  const settings = resolvePrintSettings(input);
  const sep = separations(doc, { convertSpotToProcess: settings.convertSpotToProcess });
  const notes: string[] = [];
  if (settings.convertSpotToProcess)
    notes.push('Spot colours converted to process CMYK; spot plates dropped');
  if (settings.emulsion === 'down') notes.push('Emulsion down: plates mirrored for film output');
  if (settings.polarity === 'negative')
    notes.push('Negative polarity: plates inverted for film output');
  notes.push(
    `Screening ${settings.screening.mode === 'in-rip' ? 'in-RIP' : 'host-based'} at ${settings.screening.frequencyLpi} lpi / ${settings.screening.resolutionDpi} dpi, ${settings.screening.spotFunction} spot (RIP applies the per-plate table)`,
  );
  return {
    plates: sep.plates,
    totalInkMax: sep.totalInkMax,
    spotNames: settings.convertSpotToProcess ? [] : sep.spotNames,
    screening: screeningTable(doc, settings),
    emulsion: settings.emulsion,
    polarity: settings.polarity,
    mirrored: settings.emulsion === 'down',
    negative: settings.polarity === 'negative',
    printerResolutionDpi: settings.printerResolutionDpi,
    notes,
  };
}
