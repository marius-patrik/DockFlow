import { flattenerRegions } from './flattener-regions';
import type { VectorDocument } from './model';
import { type PrintSettings, resolvePrintSettings } from './prepress';
import { FLATTENER_PPI } from './print-system';

/** Transparency-flattener decision (§21 Advanced): preset raster
 * resolution, affected regions, and whether this output bakes alpha
 * (PDF/X-1a + separations) or keeps live transparency (composite). */
export function flattenerDecision(
  doc: VectorDocument,
  input: PrintSettings,
  context: { pdfx1a?: boolean | undefined } = {},
) {
  const settings = resolvePrintSettings(input);
  const regions = flattenerRegions(doc);
  const flatten =
    regions.length > 0 && (context.pdfx1a === true || settings.output === 'separations');
  return {
    preset: settings.flattener,
    rasterPpi: FLATTENER_PPI[settings.flattener],
    regions,
    flatten,
    report: regions.length
      ? `Flattener ${settings.flattener} (${FLATTENER_PPI[settings.flattener]} ppi raster): ${regions.length} transparency region(s)${flatten ? ' flattened for this output' : ' kept live for composite output'}`
      : `Flattener ${settings.flattener}: no live transparency to flatten`,
  };
}
