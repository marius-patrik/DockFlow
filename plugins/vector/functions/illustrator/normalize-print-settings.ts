import { defaultPrintSettings, type ResolvedPrintSettings, resolvePrintSettings } from './prepress';
import { PLACEMENTS } from './print-system';

const num = (value: unknown, fallback: number, min: number, max: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

/** Junk-tolerant print-settings normalisation: unknown keys dropped,
 * wrong types fall back to defaults, numbers clamped (§21 presets and
 * stored settings from older builds stay valid). */
export function normalizePrintSettings(input: unknown): ResolvedPrintSettings {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const defaults = defaultPrintSettings();
  const marks = (typeof raw.marks === 'object' && raw.marks !== null ? raw.marks : {}) as Record<
    string,
    unknown
  >;
  const screening = (
    typeof raw.screening === 'object' && raw.screening !== null ? raw.screening : {}
  ) as Record<string, unknown>;
  return resolvePrintSettings({
    copies: Math.round(num(raw.copies, defaults.copies, 1, 999)),
    collate: bool(raw.collate, defaults.collate),
    reverseOrder: bool(raw.reverseOrder, defaults.reverseOrder),
    range: typeof raw.range === 'string' && raw.range.length <= 200 ? raw.range : defaults.range,
    ignoreArtboards: bool(raw.ignoreArtboards, defaults.ignoreArtboards),
    mediaWidth: num(raw.mediaWidth, defaults.mediaWidth, 50, 10000),
    mediaHeight: num(raw.mediaHeight, defaults.mediaHeight, 50, 10000),
    orientation: oneOf(raw.orientation, ['portrait', 'landscape'], defaults.orientation),
    scaleMode: oneOf(raw.scaleMode, ['fit', 'custom', 'tile'], defaults.scaleMode),
    scalePercent: num(raw.scalePercent, defaults.scalePercent, 1, 1000),
    tileOverlap: num(raw.tileOverlap, defaults.tileOverlap, 0, 500),
    marks: {
      trim: bool(marks.trim, defaults.marks.trim),
      registration: bool(marks.registration, defaults.marks.registration),
      colorBars: bool(marks.colorBars, defaults.marks.colorBars),
      pageInfo: bool(marks.pageInfo, defaults.marks.pageInfo),
    },
    markOffset: num(raw.markOffset, defaults.markOffset, 0, 200),
    useDocumentBleed: bool(raw.useDocumentBleed, defaults.useDocumentBleed),
    output: oneOf(raw.output, ['composite', 'separations'], defaults.output),
    convertSpotToProcess: bool(raw.convertSpotToProcess, defaults.convertSpotToProcess),
    overprint: oneOf(raw.overprint, ['preserve', 'discard', 'simulate'], defaults.overprint),
    flattener: oneOf(raw.flattener, ['high', 'medium', 'low'], defaults.flattener),
    placement: oneOf(raw.placement, PLACEMENTS, defaults.placement),
    placementOffsetX: num(raw.placementOffsetX, 0, -5000, 5000),
    placementOffsetY: num(raw.placementOffsetY, 0, -5000, 5000),
    tileMode: oneOf(raw.tileMode, ['imageable', 'full'], defaults.tileMode),
    imageableMargin: num(raw.imageableMargin, defaults.imageableMargin, 0, 500),
    overprintBlack: bool(raw.overprintBlack, defaults.overprintBlack),
    screening: {
      mode: oneOf(screening.mode, ['host', 'in-rip'], defaults.screening.mode),
      resolutionDpi: num(screening.resolutionDpi, defaults.screening.resolutionDpi, 72, 9600),
      frequencyLpi: num(screening.frequencyLpi, defaults.screening.frequencyLpi, 10, 600),
      angleOffset: num(screening.angleOffset, 0, -180, 180),
      spotFunction: oneOf(
        screening.spotFunction,
        ['round', 'diamond', 'ellipse', 'line', 'square', 'cross'],
        defaults.screening.spotFunction,
      ),
    },
    emulsion: oneOf(raw.emulsion, ['up', 'down'], defaults.emulsion),
    polarity: oneOf(raw.polarity, ['positive', 'negative'], defaults.polarity),
    printerResolutionDpi: num(raw.printerResolutionDpi, defaults.printerResolutionDpi, 72, 9600),
  });
}
