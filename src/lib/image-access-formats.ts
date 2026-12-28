/**
 * Image accessibility, internationalisation & file formats (§25/§26) — pure logic.
 *
 * §25: keyboard-operation catalogue, screen-reader descriptions (document +
 * layer alt text), WCAG contrast checking + high-contrast palette, scalable
 * UI / cursor / reduced-motion preferences, EN/CS/SK localisation helpers
 * (Intl number/date, diacritics-safe tool names + rich tooltips), RTL
 * mirroring plan.
 * §26: the format registry (read/write/status per format incl. presets),
 * magic-byte detection, real codecs for the formats sharp/ag-psd do not
 * cover (BMP, TGA incl. RLE, PBM/PGM/PPM/PAM, ICO, WBMP, ACO/ASE swatches,
 * .cube LUT), PSD/PSB fidelity reporting and clipboard/drag-drop payload
 * planning. No I/O here; the server renders/persists.
 */

/** Split into declaration parts under ./image-access-formats/ so no single file is a god-file. */
export {
  IMAGE_LOCALES,
  DEFAULT_ACCESSIBILITY,
  normalizeAccessibility,
  effectiveReducedMotion,
  KEYBOARD_COMMANDS,
  FOCUS_ORDER,
  nextFocusRegion,
  describeLayer,
  describeDocument,
  layerAnnouncement,
  relativeLuminance,
  contrastRatio,
  contrastGrade,
  hexToRgb,
} from './image-access-formats/part-01';
export type {
  ImageLocale,
  AccessibilityPrefs,
  KeyboardCommand,
  DescribableLayer,
  DescribableDocument,
  Rgb,
} from './image-access-formats/part-01';
export {
  HIGH_CONTRAST_PALETTE,
  formatLocaleNumber,
  formatLocaleDate,
  formatLocaleBytes,
  DIACRITICS_SAMPLE,
  hasDiacritics,
  TOOL_TOOLTIPS,
  toolTooltip,
  rtlPlan,
  FORMAT_REGISTRY,
  formatByExtension,
  detectFormat,
  encodeBmp,
  decodeBmp,
  encodeTga,
} from './image-access-formats/part-02';
export type { FormatStatus, FormatEntry, RawImage } from './image-access-formats/part-02';
export {
  decodeTga,
  encodePnm,
  decodePnm,
  encodeIco,
  decodeIcoPng,
  encodeWbmp,
  decodeWbmp,
  encodeAco,
  decodeAco,
  encodeAse,
  decodeAse,
  parseCubeLut,
  serializeCubeLut,
  generateCubeLut,
  applyCubeLut,
} from './image-access-formats/part-03';
export type { Swatch, CubeLut, FidelityFeature } from './image-access-formats/part-03';
export { psdFidelityReport, clipboardPlan, dropPlan } from './image-access-formats/part-04';
