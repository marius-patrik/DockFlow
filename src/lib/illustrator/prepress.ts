/** Print & prepress engine (slice 7, parity §1/§21/§26). Pure functions
 * shared by the panel, the server exporters and MCP agents: separations,
 * preflight, print tiling/marks geometry, colour-mode conversion,
 * document statistics, XMP metadata and the package manifest. */

export type {
  InkPlate,
  LinkEntry,
  PreflightIssue,
  PrintPage,
  PrintPlacement,
  PrintSettings,
  ResolvedPrintSettings,
  ScreeningSettings,
  VectorFormat,
} from './prepress/part-01';
/** Split into declaration parts under ./prepress/ so no single file is a god-file. */
export {
  defaultPrintSettings,
  defaultScreening,
  detectVectorFormat,
  linkInventory,
  parsePrintRange,
  placementOrigin,
  preflight,
  resolvePrintSettings,
  separations,
} from './prepress/part-01';
export type { PrinterMark } from './prepress/part-02';
export {
  buildXmp,
  convertColorMode,
  documentStatistics,
  packageReport,
  parseXmp,
  planPrintPages,
  printerMarks,
} from './prepress/part-02';
