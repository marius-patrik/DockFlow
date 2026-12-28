/** Print & prepress engine (slice 7, parity §1/§21/§26). Pure functions
 * shared by the panel, the server exporters and MCP agents: separations,
 * preflight, print tiling/marks geometry, colour-mode conversion,
 * document statistics, XMP metadata and the package manifest. */

/** Split into declaration parts under ./prepress/ so no single file is a god-file. */
export {
  detectVectorFormat,
  separations,
  preflight,
  linkInventory,
  parsePrintRange,
  defaultScreening,
  resolvePrintSettings,
  defaultPrintSettings,
  placementOrigin,
} from './prepress/part-01';
export type {
  VectorFormat,
  InkPlate,
  PreflightIssue,
  LinkEntry,
  PrintPlacement,
  ScreeningSettings,
  PrintSettings,
  ResolvedPrintSettings,
  PrintPage,
} from './prepress/part-01';
export {
  planPrintPages,
  printerMarks,
  convertColorMode,
  documentStatistics,
  buildXmp,
  parseXmp,
  packageReport,
} from './prepress/part-02';
export type { PrinterMark } from './prepress/part-02';
