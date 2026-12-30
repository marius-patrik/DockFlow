/**
 * Document §8 Mailings — envelopes & labels depth
 * (.agents/notes/requirements/document-mailings.md).
 * Pure and junk-tolerant: envelope options (size, delivery/return
 * fonts and positions, omit-return, print feed), return-address
 * default from user info, add-envelope section plan, label options
 * lookup, custom label geometry with named issues, label placements
 * across pages (including a partial-sheet start cell), update-labels
 * propagation and a new-document-from-labels page plan. Rendering,
 * dialogs and printing stay with the panel/print layers; this module
 * only decides geometry and text placement, in millimetres.
 */
import { ENVELOPES, type EnvelopeSize, LABELS, type LabelSize } from './mailings';

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const round2 = (value: number) => Math.round(value * 100) / 100;
const text = (value: unknown, cap = 2000) => (typeof value === 'string' ? value.slice(0, cap) : '');
const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/* ------------------------------------------------------------------ */
/* Envelopes                                                           */
/* ------------------------------------------------------------------ */

export type EnvelopeFeedMethod =
  | 'face-up-center'
  | 'face-up-left'
  | 'face-up-right'
  | 'face-down-center'
  | 'face-down-left'
  | 'face-down-right';

export const ENVELOPE_FEED_METHODS: EnvelopeFeedMethod[] = [
  'face-up-center',
  'face-up-left',
  'face-up-right',
  'face-down-center',
  'face-down-left',
  'face-down-right',
];

export interface AddressFont {
  family: string;
  sizePt: number;
  bold: boolean;
}

export interface EnvelopeOptions {
  sizeId: string;
  omitReturnAddress: boolean;
  deliveryFont: AddressFont;
  returnFont: AddressFont;
  /** Delivery block offset from the envelope's left/top edge; null = auto. */
  deliveryFromLeftMm: number | null;
  deliveryFromTopMm: number | null;
  returnFromLeftMm: number | null;
  returnFromTopMm: number | null;
  feedMethod: EnvelopeFeedMethod;
  /** Rotate the envelope 180° when feeding (clockwise feed). */
  feedClockwise: boolean;
}

function normalizeFont(value: unknown, fallback: AddressFont): AddressFont {
  const raw = (value ?? {}) as Partial<AddressFont>;
  return {
    family: text(raw.family, 100).trim() || fallback.family,
    sizePt: clamp(num(raw.sizePt, fallback.sizePt), 6, 72),
    bold: raw.bold === true,
  };
}

const offset = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(value, 0, 500) : null;

export function normalizeEnvelopeOptions(value: unknown): EnvelopeOptions {
  const raw = (value ?? {}) as Partial<EnvelopeOptions>;
  return {
    sizeId: ENVELOPES.some((e) => e.id === raw.sizeId) ? (raw.sizeId as string) : 'dl',
    omitReturnAddress: raw.omitReturnAddress === true,
    deliveryFont: normalizeFont(raw.deliveryFont, {
      family: 'Calibri',
      sizePt: 12,
      bold: false,
    }),
    returnFont: normalizeFont(raw.returnFont, { family: 'Calibri', sizePt: 10, bold: false }),
    deliveryFromLeftMm: offset(raw.deliveryFromLeftMm),
    deliveryFromTopMm: offset(raw.deliveryFromTopMm),
    returnFromLeftMm: offset(raw.returnFromLeftMm),
    returnFromTopMm: offset(raw.returnFromTopMm),
    feedMethod: ENVELOPE_FEED_METHODS.includes(raw.feedMethod as EnvelopeFeedMethod)
      ? (raw.feedMethod as EnvelopeFeedMethod)
      : 'face-up-center',
    feedClockwise: raw.feedClockwise === true,
  };
}

export function envelopeSize(options: EnvelopeOptions): EnvelopeSize {
  return ENVELOPES.find((e) => e.id === options.sizeId) ?? (ENVELOPES[0] as EnvelopeSize);
}

/** Named problems with envelope options; empty means printable geometry. */
export function envelopeOptionIssues(value: unknown): string[] {
  const raw = (value ?? {}) as Partial<EnvelopeOptions>;
  const options = normalizeEnvelopeOptions(value);
  const size = envelopeSize(options);
  const issues: string[] = [];
  if (raw.sizeId !== undefined && !ENVELOPES.some((e) => e.id === raw.sizeId))
    issues.push('unknown-envelope-size');
  if (
    raw.feedMethod !== undefined &&
    !ENVELOPE_FEED_METHODS.includes(raw.feedMethod as EnvelopeFeedMethod)
  )
    issues.push('unknown-feed-method');
  if ((options.deliveryFromLeftMm ?? 0) >= size.widthMm - 20)
    issues.push('delivery-position-outside-envelope');
  if ((options.deliveryFromTopMm ?? 0) >= size.heightMm - 10)
    issues.push('delivery-position-outside-envelope');
  if (!options.omitReturnAddress && (options.returnFromLeftMm ?? 0) >= size.widthMm - 20)
    issues.push('return-position-outside-envelope');
  if (!options.omitReturnAddress && (options.returnFromTopMm ?? 0) >= size.heightMm - 10)
    issues.push('return-position-outside-envelope');
  return [...new Set(issues)];
}

export interface EnvelopeAddressBox {
  xMm: number;
  yMm: number;
  widthMm: number;
  font: AddressFont;
  text: string;
}

export interface EnvelopeLayout {
  size: EnvelopeSize;
  delivery: EnvelopeAddressBox;
  returnAddress: EnvelopeAddressBox | null;
  feedMethod: EnvelopeFeedMethod;
  /** Rotation to apply when feeding, degrees clockwise. */
  feedRotationDeg: 0 | 180;
  issues: string[];
}

/**
 * Place delivery/return blocks on the envelope. Auto positions match
 * Word's defaults: return top-left with a small inset, delivery
 * centred horizontally in the lower half. Explicit offsets are
 * clamped so a block always starts on the envelope.
 */
export function envelopeLayout(
  value: unknown,
  deliveryAddress: string,
  returnAddress: string,
): EnvelopeLayout {
  const options = normalizeEnvelopeOptions(value);
  const size = envelopeSize(options);
  const deliveryWidth = round2(Math.min(100, size.widthMm * 0.55));
  const delivery: EnvelopeAddressBox = {
    xMm: round2(
      clamp(options.deliveryFromLeftMm ?? (size.widthMm - deliveryWidth) / 2, 0, size.widthMm - 20),
    ),
    yMm: round2(clamp(options.deliveryFromTopMm ?? size.heightMm * 0.45, 0, size.heightMm - 10)),
    widthMm: deliveryWidth,
    font: options.deliveryFont,
    text: text(deliveryAddress),
  };
  const returnText = text(returnAddress).trim();
  const returnBox: EnvelopeAddressBox | null =
    options.omitReturnAddress || !returnText
      ? null
      : {
          xMm: round2(clamp(options.returnFromLeftMm ?? 6, 0, size.widthMm - 20)),
          yMm: round2(clamp(options.returnFromTopMm ?? 6, 0, size.heightMm - 10)),
          widthMm: round2(Math.min(85, size.widthMm * 0.45)),
          font: options.returnFont,
          text: returnText,
        };
  return {
    size,
    delivery,
    returnAddress: returnBox,
    feedMethod: options.feedMethod,
    feedRotationDeg: options.feedClockwise ? 180 : 0,
    issues: envelopeOptionIssues(value),
  };
}

export interface UserInfoAddress {
  name?: string;
  company?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

/** Default return address composed from user info; blank lines dropped. */
export function returnAddressDefault(info: unknown): string {
  const raw = (info ?? {}) as UserInfoAddress;
  const cityLine = [text(raw.postalCode, 50), text(raw.city, 100), text(raw.state, 100)]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  return [
    text(raw.name, 200),
    text(raw.company, 200),
    text(raw.address1, 300),
    text(raw.address2, 300),
    cityLine,
    text(raw.country, 100),
  ]
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

export interface EnvelopeSectionPlan {
  /** Section inserted at the start of the document. */
  position: 'document-start';
  pageWidthMm: number;
  pageHeightMm: number;
  orientation: 'landscape' | 'portrait';
  marginMm: number;
  layout: EnvelopeLayout;
  /** The original document body follows in its own section. */
  bodySectionFollows: true;
}

/** Plan for "Add to Document": envelope section first, body after it. */
export function envelopeSectionPlan(
  value: unknown,
  deliveryAddress: string,
  returnAddress: string,
): EnvelopeSectionPlan {
  const layout = envelopeLayout(value, deliveryAddress, returnAddress);
  return {
    position: 'document-start',
    pageWidthMm: layout.size.widthMm,
    pageHeightMm: layout.size.heightMm,
    orientation: layout.size.widthMm >= layout.size.heightMm ? 'landscape' : 'portrait',
    marginMm: 6,
    layout,
    bodySectionFollows: true,
  };
}

/* ------------------------------------------------------------------ */
/* Labels                                                              */
/* ------------------------------------------------------------------ */

export type LabelPrinterType = 'page' | 'continuous-feed';

export interface LabelOptionsQuery {
  vendor?: string;
  product?: string;
}

/** Catalogue lookup for the label-options dialog (vendor/product). */
export function findLabelOptions(query: LabelOptionsQuery = {}): LabelSize[] {
  const fold = (value: string) => value.trim().toLowerCase();
  return LABELS.filter(
    (label) =>
      (!query.vendor || fold(label.vendor) === fold(query.vendor)) &&
      (!query.product || fold(label.product) === fold(query.product)),
  );
}

export const LABEL_PAGE_SIZES = {
  a4: { id: 'a4', widthMm: 210, heightMm: 297 },
  letter: { id: 'letter', widthMm: 215.9, heightMm: 279.4 },
} as const;
export type LabelPageSizeId = keyof typeof LABEL_PAGE_SIZES;

export interface CustomLabel {
  name: string;
  pageSizeId: LabelPageSizeId;
  printerType: LabelPrinterType;
  topMarginMm: number;
  sideMarginMm: number;
  labelWidthMm: number;
  labelHeightMm: number;
  /** Distance between the left edges of adjacent columns. */
  horizontalPitchMm: number;
  /** Distance between the top edges of adjacent rows. */
  verticalPitchMm: number;
  columns: number;
  rows: number;
}

export function normalizeCustomLabel(value: unknown): CustomLabel {
  const raw = (value ?? {}) as Partial<CustomLabel>;
  const labelWidthMm = clamp(num(raw.labelWidthMm, 63.5), 1, 500);
  const labelHeightMm = clamp(num(raw.labelHeightMm, 38.1), 1, 500);
  return {
    name: text(raw.name, 100).trim() || 'Custom label',
    pageSizeId: raw.pageSizeId === 'letter' ? 'letter' : 'a4',
    printerType: raw.printerType === 'continuous-feed' ? 'continuous-feed' : 'page',
    topMarginMm: clamp(num(raw.topMarginMm, 15), 0, 200),
    sideMarginMm: clamp(num(raw.sideMarginMm, 7), 0, 200),
    labelWidthMm,
    labelHeightMm,
    horizontalPitchMm: clamp(num(raw.horizontalPitchMm, labelWidthMm), 1, 500),
    verticalPitchMm: clamp(num(raw.verticalPitchMm, labelHeightMm), 1, 500),
    columns: Math.round(clamp(num(raw.columns, 3), 1, 50)),
    rows: Math.round(clamp(num(raw.rows, 7), 1, 50)),
  };
}

/** Named geometry problems for a custom label; empty means it fits. */
export function customLabelIssues(value: unknown): string[] {
  const label = normalizeCustomLabel(value);
  const page = LABEL_PAGE_SIZES[label.pageSizeId];
  const issues: string[] = [];
  if (label.horizontalPitchMm < label.labelWidthMm) issues.push('horizontal-pitch-too-small');
  if (label.verticalPitchMm < label.labelHeightMm) issues.push('vertical-pitch-too-small');
  const usedWidth =
    label.sideMarginMm * 2 + label.horizontalPitchMm * (label.columns - 1) + label.labelWidthMm;
  const usedHeight =
    label.topMarginMm * 2 + label.verticalPitchMm * (label.rows - 1) + label.labelHeightMm;
  if (label.printerType === 'page' && usedWidth > page.widthMm + 0.01)
    issues.push('label-grid-wider-than-page');
  if (label.printerType === 'page' && usedHeight > page.heightMm + 0.01)
    issues.push('label-grid-taller-than-page');
  return issues;
}

/** Convert a fitting custom label to a catalogue LabelSize, else null. */
export function customLabelToLabelSize(value: unknown): LabelSize | null {
  if (customLabelIssues(value).length > 0) return null;
  const label = normalizeCustomLabel(value);
  return {
    id: `custom-${label.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    vendor: 'Custom',
    product: label.name,
    widthMm: label.labelWidthMm,
    heightMm: label.labelHeightMm,
    columns: label.columns,
    rows: label.rows,
  };
}

export interface LabelPlacement {
  index: number;
  page: number;
  row: number;
  column: number;
  xMm: number;
  yMm: number;
}

/**
 * Cell position of every label across pages. `startRow`/`startColumn`
 * (1-based) begin on a partly-used sheet; positions derive from the
 * custom-label geometry when given, else butt-cut catalogue geometry
 * centred on the page.
 */
export function labelPlacements(
  label: LabelSize,
  count: number,
  options: { startRow?: number; startColumn?: number; custom?: unknown } = {},
): LabelPlacement[] {
  const total = Math.round(clamp(count, 0, 5000));
  const custom = options.custom === undefined ? null : normalizeCustomLabel(options.custom);
  const page = LABEL_PAGE_SIZES[custom?.pageSizeId ?? 'a4'];
  const pitchX = custom?.horizontalPitchMm ?? label.widthMm;
  const pitchY = custom?.verticalPitchMm ?? label.heightMm;
  const marginX = custom?.sideMarginMm ?? Math.max(0, (page.widthMm - pitchX * label.columns) / 2);
  const marginY = custom?.topMarginMm ?? Math.max(0, (page.heightMm - pitchY * label.rows) / 2);
  const perPage = label.rows * label.columns;
  const startCell =
    (Math.round(clamp(options.startRow ?? 1, 1, label.rows)) - 1) * label.columns +
    (Math.round(clamp(options.startColumn ?? 1, 1, label.columns)) - 1);
  return Array.from({ length: total }, (_, index) => {
    const cell = startCell + index;
    const pageIndex = Math.floor(cell / perPage);
    const cellOnPage = cell % perPage;
    const row = Math.floor(cellOnPage / label.columns);
    const column = cellOnPage % label.columns;
    return {
      index,
      page: pageIndex + 1,
      row: row + 1,
      column: column + 1,
      xMm: round2(marginX + column * pitchX),
      yMm: round2(marginY + row * pitchY),
    };
  });
}

/**
 * Update Labels: propagate the template (by default the first label's
 * content) to every cell of the sheet, preserving the grid shape.
 * Ragged input is normalised to the label's rows × columns.
 */
export function propagateLabelTemplate(
  label: LabelSize,
  cells: unknown,
  template?: string,
): string[][] {
  const grid = Array.from({ length: label.rows }, (_, row) =>
    Array.from({ length: label.columns }, (_, column) => {
      const cell = Array.isArray(cells) ? (cells[row] as unknown) : undefined;
      return Array.isArray(cell) ? text(cell[column]) : '';
    }),
  );
  const source = template ?? grid[0]?.[0] ?? '';
  return grid.map((row) => row.map(() => source));
}

export interface LabelsDocumentPlan {
  label: LabelSize;
  pageWidthMm: number;
  pageHeightMm: number;
  /** One grid of address text per page, row-major. */
  pages: string[][][];
  labelCount: number;
  pageCount: number;
}

/** Plan for "New Document" from labels: addresses paginated by sheet. */
export function labelsDocumentPlan(
  label: LabelSize,
  addresses: string[],
  options: { startRow?: number; startColumn?: number; pageSizeId?: LabelPageSizeId } = {},
): LabelsDocumentPlan {
  const page = LABEL_PAGE_SIZES[options.pageSizeId ?? 'a4'];
  const placements = labelPlacements(label, addresses.length, options);
  const pageCount = placements.length ? (placements[placements.length - 1]?.page ?? 1) : 0;
  const pages: string[][][] = Array.from({ length: pageCount }, () =>
    Array.from({ length: label.rows }, () => Array<string>(label.columns).fill('')),
  );
  placements.forEach((placement, i) => {
    const row = pages[placement.page - 1]?.[placement.row - 1];
    if (row) row[placement.column - 1] = text(addresses[i]);
  });
  return {
    label,
    pageWidthMm: page.widthMm,
    pageHeightMm: page.heightMm,
    pages,
    labelCount: placements.length,
    pageCount,
  };
}

export function envelopeLabelsCatalogue() {
  return {
    feedMethods: [...ENVELOPE_FEED_METHODS],
    pageSizes: Object.values(LABEL_PAGE_SIZES),
    printerTypes: ['page', 'continuous-feed'] as LabelPrinterType[],
    defaultEnvelopeOptions: normalizeEnvelopeOptions(null),
  };
}
