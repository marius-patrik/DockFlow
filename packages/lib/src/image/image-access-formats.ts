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

export type { AccessibilityPrefs } from '@dockflow/lib/image/image-access-formats/part-01';
/** Split into declaration parts under ./image-access-formats/ so no single file is a god-file. */
export {
  contrastGrade,
  contrastRatio,
  describeDocument,
  describeLayer,
  effectiveReducedMotion,
  hexToRgb,
  KEYBOARD_COMMANDS,
  layerAnnouncement,
  nextFocusRegion,
  normalizeAccessibility,
} from '@dockflow/lib/image/image-access-formats/part-01';
export type { RawImage } from '@dockflow/lib/image/image-access-formats/part-02';
export {
  DIACRITICS_SAMPLE,
  decodeBmp,
  detectFormat,
  encodeBmp,
  encodeTga,
  FORMAT_REGISTRY,
  formatByExtension,
  formatLocaleBytes,
  formatLocaleDate,
  formatLocaleNumber,
  HIGH_CONTRAST_PALETTE,
  hasDiacritics,
  rtlPlan,
  toolTooltip,
} from '@dockflow/lib/image/image-access-formats/part-02';

export {
  applyCubeLut,
  decodeAco,
  decodeAse,
  decodeIcoPng,
  decodePnm,
  decodeTga,
  decodeWbmp,
  encodeAco,
  encodeAse,
  encodeIco,
  encodePnm,
  encodeWbmp,
  generateCubeLut,
  parseCubeLut,
  serializeCubeLut,
} from '@dockflow/lib/image/image-access-formats/part-03';
export {
  clipboardPlan,
  dropPlan,
  psdFidelityReport,
} from '@dockflow/lib/image/image-access-formats/part-04';
