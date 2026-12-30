/** Print & prepress engine (slice 7, parity §1/§21/§26). Pure functions
 * shared by the panel, the server exporters and MCP agents: separations,
 * preflight, print tiling/marks geometry, colour-mode conversion,
 * document statistics, XMP metadata and the package manifest. */

export { buildXmp } from './prepress/build-xmp';
export { convertColorMode } from './prepress/convert-color-mode';
/** Split into declaration parts under ./prepress/ so no single file is a god-file. */
export { defaultPrintSettings } from './prepress/default-print-settings';
export { detectVectorFormat } from './prepress/detect-vector-format';
export { documentStatistics } from './prepress/document-statistics';
export { linkInventory } from './prepress/link-inventory';
export { packageReport } from './prepress/package-report';
export { parsePrintRange } from './prepress/parse-print-range';
export { parseXmp } from './prepress/parse-xmp';
export { placementOrigin } from './prepress/placement-origin';
export { planPrintPages } from './prepress/plan-print-pages';
export { preflight } from './prepress/preflight';
export type {
  LinkEntry,
  PrintPage,
  PrintPlacement,
  PrintSettings,
  ResolvedPrintSettings,
} from './prepress/prepress-types';
export { printerMarks } from './prepress/printer-marks';
export { resolvePrintSettings } from './prepress/resolve-print-settings';
export { separations } from './prepress/separations';
