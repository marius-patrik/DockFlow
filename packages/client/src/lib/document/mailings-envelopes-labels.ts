/**
 * Document §8 Mailings — Envelopes & Labels options engine
 * (.agents/notes/requirements/document-mailings.md).
 *
 * Word's Envelopes dialog (delivery/return address, omit return,
 * return address defaulting from user info, envelope size incl.
 * custom, delivery/return fonts, print position/feed method, add
 * envelope to document as a section at the start) and Labels dialog
 * (vendor/product lookup, custom label sizes with page geometry,
 * printer type, full page of the same label, single label by
 * row/column, new document from labels). Pure and junk-tolerant
 * like `mailings.ts`: unknown input normalises defensively, invalid
 * sizes/geometry/positions refuse by name instead of silently
 * falling back (the base `labelSheet` ignores an out-of-range
 * single label; this engine names it), and print itself stays
 * status-only — the output is a plan a panel/printer can execute.
 * Panel wiring remains separate checklist work.
 */
import { ENVELOPES, type EnvelopeSize, LABELS, type LabelSize, labelSheet } from './mailings';

const MAX_ADDRESS_CHARS = 2000;
const MAX_ADDRESSES = 5000;
const EPSILON_MM = 0.05;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const cleanText = (value: unknown, max = MAX_ADDRESS_CHARS): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const cleanNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const roundMm = (value: number) => Math.round(value * 100) / 100;

/* ------------------------------------------------------------------ */
/* Return address from user info                                       */
/* ------------------------------------------------------------------ */

export interface MailingsUserInfo {
  name?: string;
  company?: string;
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

/** Compose the default return address from user info (Word: Options → User name/address). */
export function returnAddressFromUserInfo(info: unknown): string {
  if (!isRecord(info)) return '';
  const cityLine = [
    cleanText(info.postalCode, 32),
    cleanText(info.city, 128),
    cleanText(info.state, 128),
  ]
    .filter(Boolean)
    .join(' ');
  return [
    cleanText(info.name, 256),
    cleanText(info.company, 256),
    cleanText(info.address1, 256),
    cleanText(info.address2, 256),
    cityLine,
    cleanText(info.country, 128),
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, MAX_ADDRESS_CHARS);
}

/* ------------------------------------------------------------------ */
/* Envelopes                                                           */
/* ------------------------------------------------------------------ */

export type EnvelopeFeedMethod = 'tray' | 'manual';
export type EnvelopeFeedFace = 'face-up' | 'face-down';
export type EnvelopeFeedPosition = 'left' | 'center' | 'right';
export type EnvelopeFeedRotation = 'none' | 'clockwise' | 'counterclockwise';

export interface EnvelopeFont {
  family: string;
  sizePt: number;
  bold: boolean;
}

export interface EnvelopeOptions {
  size: EnvelopeSize;
  customSize: boolean;
  omitReturnAddress: boolean;
  deliveryFont: EnvelopeFont;
  returnFont: EnvelopeFont;
  feed: {
    method: EnvelopeFeedMethod;
    face: EnvelopeFeedFace;
    position: EnvelopeFeedPosition;
    rotation: EnvelopeFeedRotation;
  };
}

const FEED_METHODS: EnvelopeFeedMethod[] = ['tray', 'manual'];
const FEED_FACES: EnvelopeFeedFace[] = ['face-up', 'face-down'];
const FEED_POSITIONS: EnvelopeFeedPosition[] = ['left', 'center', 'right'];
const FEED_ROTATIONS: EnvelopeFeedRotation[] = ['none', 'clockwise', 'counterclockwise'];

function normalizeFont(
  value: unknown,
  fallbackSizePt: number,
  issues: string[],
  label: string,
): EnvelopeFont {
  const raw = isRecord(value) ? value : {};
  const sizePt = cleanNumber(raw.sizePt);
  if (sizePt !== null && (sizePt < 6 || sizePt > 72))
    issues.push(`${label}-font-size-out-of-range`);
  return {
    family: cleanText(raw.family, 128) || 'Calibri',
    sizePt: sizePt === null ? fallbackSizePt : Math.min(72, Math.max(6, sizePt)),
    bold: raw.bold === true,
  };
}

function pickEnum<T extends string>(
  value: unknown,
  allowed: T[],
  fallback: T,
  issue: string,
  issues: string[],
): T {
  if (value === undefined) return fallback;
  if (typeof value === 'string' && (allowed as string[]).includes(value)) return value as T;
  issues.push(issue);
  return fallback;
}

export interface NormalizedEnvelopeOptions {
  /** Null only when the size itself is unusable; other problems default with a named issue. */
  options: EnvelopeOptions | null;
  issues: string[];
}

/**
 * Normalise envelope options: `sizeId` from the catalogue, or
 * `customSize: { widthMm, heightMm }` (50–500 × 30–500 mm, wider
 * than tall as fed landscape). An unknown size id or invalid custom
 * size refuses by name — never a silent DL fallback.
 */
export function normalizeEnvelopeOptions(value: unknown): NormalizedEnvelopeOptions {
  const raw = isRecord(value) ? value : {};
  const issues: string[] = [];
  let size: EnvelopeSize | null = null;
  let customSize = false;
  if (isRecord(raw.customSize)) {
    const widthMm = cleanNumber(raw.customSize.widthMm);
    const heightMm = cleanNumber(raw.customSize.heightMm);
    if (
      widthMm === null ||
      heightMm === null ||
      widthMm < 50 ||
      widthMm > 500 ||
      heightMm < 30 ||
      heightMm > 500
    ) {
      issues.push('custom-envelope-size-out-of-range');
    } else if (widthMm < heightMm) {
      issues.push('custom-envelope-not-landscape');
    } else {
      customSize = true;
      size = {
        id: 'custom',
        label: cleanText(raw.customSize.label, 64) || 'Custom',
        widthMm: roundMm(widthMm),
        heightMm: roundMm(heightMm),
      };
    }
  } else if (raw.sizeId !== undefined) {
    const sizeId = cleanText(raw.sizeId, 32).toLowerCase();
    size = ENVELOPES.find((envelope) => envelope.id === sizeId) ?? null;
    if (!size) issues.push('unknown-envelope-size');
  } else {
    size = ENVELOPES[0] ?? null;
  }
  const feed = isRecord(raw.feed) ? raw.feed : {};
  const options: EnvelopeOptions | null = size
    ? {
        size,
        customSize,
        omitReturnAddress: raw.omitReturnAddress === true,
        deliveryFont: normalizeFont(raw.deliveryFont, 12, issues, 'delivery'),
        returnFont: normalizeFont(raw.returnFont, 10, issues, 'return'),
        feed: {
          method: pickEnum(feed.method, FEED_METHODS, 'tray', 'unknown-feed-method', issues),
          face: pickEnum(feed.face, FEED_FACES, 'face-up', 'unknown-feed-face', issues),
          position: pickEnum(
            feed.position,
            FEED_POSITIONS,
            'center',
            'unknown-feed-position',
            issues,
          ),
          rotation: pickEnum(
            feed.rotation,
            FEED_ROTATIONS,
            'none',
            'unknown-feed-rotation',
            issues,
          ),
        },
      }
    : null;
  return { options, issues };
}

export interface EnvelopePlan {
  size: EnvelopeSize | null;
  deliveryAddress: string;
  /** Empty when omitted or when neither an explicit address nor user info supplies one. */
  returnAddress: string;
  returnAddressSource: 'explicit' | 'user-info' | 'omitted' | 'none';
  deliveryFont: EnvelopeFont | null;
  returnFont: EnvelopeFont | null;
  feed: EnvelopeOptions['feed'] | null;
  /** Print rotation in degrees implied by the feed rotation. */
  rotationDegrees: 0 | 90 | 270;
  /** Address block origins in mm from the envelope's top-left, landscape. */
  positionsMm: {
    returnAddress: { x: number; y: number };
    deliveryAddress: { x: number; y: number };
  } | null;
  /** Section descriptor for "add envelope to document" (section at start). */
  section: {
    kind: 'envelope-section';
    position: 'start';
    widthMm: number;
    heightMm: number;
    orientation: 'landscape';
    deliveryAddress: string;
    returnAddress: string;
  } | null;
  issues: string[];
}

/**
 * Build one envelope print/add-to-document plan. Delivery address is
 * required; return address resolves explicit → user-info default,
 * and `omitReturnAddress` clears both.
 */
export function envelopePlan(input: unknown): EnvelopePlan {
  const raw = isRecord(input) ? input : {};
  const { options, issues } = normalizeEnvelopeOptions(raw.options ?? raw);
  const deliveryAddress = cleanText(raw.deliveryAddress);
  if (!deliveryAddress) issues.push('missing-delivery-address');
  const explicitReturn = cleanText(raw.returnAddress);
  const userInfoReturn = returnAddressFromUserInfo(raw.userInfo);
  let returnAddress = '';
  let returnAddressSource: EnvelopePlan['returnAddressSource'] = 'none';
  if (options?.omitReturnAddress) {
    returnAddressSource = 'omitted';
  } else if (explicitReturn) {
    returnAddress = explicitReturn;
    returnAddressSource = 'explicit';
  } else if (userInfoReturn) {
    returnAddress = userInfoReturn;
    returnAddressSource = 'user-info';
  }
  const rotation = options?.feed.rotation ?? 'none';
  const size = options?.size ?? null;
  const usable = size !== null && deliveryAddress !== '';
  return {
    size,
    deliveryAddress,
    returnAddress,
    returnAddressSource,
    deliveryFont: options?.deliveryFont ?? null,
    returnFont: options?.returnFont ?? null,
    feed: options?.feed ?? null,
    rotationDegrees: rotation === 'clockwise' ? 90 : rotation === 'counterclockwise' ? 270 : 0,
    positionsMm: size
      ? {
          returnAddress: { x: 10, y: 8 },
          deliveryAddress: {
            x: roundMm(size.widthMm * 0.4),
            y: roundMm(size.heightMm * 0.45),
          },
        }
      : null,
    section: usable
      ? {
          kind: 'envelope-section',
          position: 'start',
          widthMm: size.widthMm,
          heightMm: size.heightMm,
          orientation: 'landscape',
          deliveryAddress,
          returnAddress,
        }
      : null,
    issues,
  };
}

export interface AddEnvelopeSectionResult {
  sections: Record<string, unknown>[];
  added: boolean;
  issues: string[];
}

/**
 * "Add envelope to document": prepend the plan's envelope section.
 * Refuses by name when the plan has no section or the document
 * already starts with an envelope section (Word keeps one).
 */
export function addEnvelopeSection(
  sections: unknown,
  plan: EnvelopePlan,
): AddEnvelopeSectionResult {
  const existing = (Array.isArray(sections) ? sections : [])
    .filter(isRecord)
    .slice(0, 1000)
    .map((section) => ({ ...section }));
  if (!plan.section) return { sections: existing, added: false, issues: ['no-envelope-section'] };
  if (existing[0]?.kind === 'envelope-section') {
    return { sections: existing, added: false, issues: ['envelope-section-already-present'] };
  }
  return { sections: [{ ...plan.section }, ...existing], added: true, issues: [] };
}

/* ------------------------------------------------------------------ */
/* Labels                                                              */
/* ------------------------------------------------------------------ */

export type LabelPrinterType = 'laser' | 'inkjet' | 'dot-matrix' | 'thermal';
const PRINTER_TYPES: LabelPrinterType[] = ['laser', 'inkjet', 'dot-matrix', 'thermal'];

export interface CustomLabelSize extends LabelSize {
  pageWidthMm: number;
  pageHeightMm: number;
  marginTopMm: number;
  marginLeftMm: number;
  horizontalPitchMm: number;
  verticalPitchMm: number;
}

export interface LabelOptions {
  label: LabelSize | CustomLabelSize;
  customSize: boolean;
  printerType: LabelPrinterType;
}

export interface NormalizedLabelOptions {
  options: LabelOptions | null;
  issues: string[];
}

function normalizeCustomLabel(
  value: Record<string, unknown>,
  issues: string[],
): CustomLabelSize | null {
  const widthMm = cleanNumber(value.widthMm);
  const heightMm = cleanNumber(value.heightMm);
  const columns = cleanNumber(value.columns);
  const rows = cleanNumber(value.rows);
  const pageWidthMm = cleanNumber(value.pageWidthMm) ?? 210;
  const pageHeightMm = cleanNumber(value.pageHeightMm) ?? 297;
  const marginTopMm = cleanNumber(value.marginTopMm) ?? 0;
  const marginLeftMm = cleanNumber(value.marginLeftMm) ?? 0;
  if (
    widthMm === null ||
    heightMm === null ||
    columns === null ||
    rows === null ||
    widthMm < 5 ||
    widthMm > pageWidthMm ||
    heightMm < 5 ||
    heightMm > pageHeightMm ||
    !Number.isInteger(columns) ||
    !Number.isInteger(rows) ||
    columns < 1 ||
    columns > 20 ||
    rows < 1 ||
    rows > 50 ||
    pageWidthMm < 50 ||
    pageWidthMm > 1000 ||
    pageHeightMm < 50 ||
    pageHeightMm > 1000 ||
    marginTopMm < 0 ||
    marginLeftMm < 0
  ) {
    issues.push('custom-label-size-out-of-range');
    return null;
  }
  const horizontalPitchMm = cleanNumber(value.horizontalPitchMm) ?? widthMm;
  const verticalPitchMm = cleanNumber(value.verticalPitchMm) ?? heightMm;
  if (horizontalPitchMm < widthMm - EPSILON_MM || verticalPitchMm < heightMm - EPSILON_MM) {
    issues.push('custom-label-pitch-overlaps');
    return null;
  }
  const neededWidthMm = marginLeftMm + (columns - 1) * horizontalPitchMm + widthMm;
  const neededHeightMm = marginTopMm + (rows - 1) * verticalPitchMm + heightMm;
  if (neededWidthMm > pageWidthMm + EPSILON_MM || neededHeightMm > pageHeightMm + EPSILON_MM) {
    issues.push('custom-label-grid-exceeds-page');
    return null;
  }
  return {
    id: 'custom',
    vendor: cleanText(value.vendor, 64) || 'Custom',
    product: cleanText(value.product, 64) || 'Custom',
    widthMm: roundMm(widthMm),
    heightMm: roundMm(heightMm),
    columns,
    rows,
    pageWidthMm: roundMm(pageWidthMm),
    pageHeightMm: roundMm(pageHeightMm),
    marginTopMm: roundMm(marginTopMm),
    marginLeftMm: roundMm(marginLeftMm),
    horizontalPitchMm: roundMm(horizontalPitchMm),
    verticalPitchMm: roundMm(verticalPitchMm),
  };
}

/**
 * Normalise label options: `labelId`, or `vendor` + `product`
 * (case-insensitive catalogue lookup), or `customLabel` geometry.
 * Unknown products and geometry that cannot fit the page refuse by
 * name — never a silent first-label fallback.
 */
export function normalizeLabelOptions(value: unknown): NormalizedLabelOptions {
  const raw = isRecord(value) ? value : {};
  const issues: string[] = [];
  let label: LabelSize | CustomLabelSize | null = null;
  let customSize = false;
  if (isRecord(raw.customLabel)) {
    label = normalizeCustomLabel(raw.customLabel, issues);
    customSize = label !== null;
  } else if (raw.labelId !== undefined || raw.vendor !== undefined || raw.product !== undefined) {
    const labelId = cleanText(raw.labelId, 64).toLowerCase();
    const vendor = cleanText(raw.vendor, 64).toLowerCase();
    const product = cleanText(raw.product, 64).toLowerCase();
    label =
      LABELS.find(
        (entry) =>
          (labelId !== '' && entry.id === labelId) ||
          (vendor !== '' &&
            product !== '' &&
            entry.vendor.toLowerCase() === vendor &&
            entry.product.toLowerCase() === product),
      ) ?? null;
    if (!label) issues.push('unknown-label-product');
  } else {
    label = LABELS[0] ?? null;
  }
  const printerType = pickEnum(
    raw.printerType,
    PRINTER_TYPES,
    'laser',
    'unknown-printer-type',
    issues,
  );
  return { options: label ? { label, customSize, printerType } : null, issues };
}

export type LabelsMode = 'sheet' | 'full-page-same' | 'single';

export interface LabelsDocumentPlan {
  label: LabelSize | CustomLabelSize | null;
  printerType: LabelPrinterType | null;
  mode: LabelsMode;
  cellsPerPage: number;
  /** One grid per page; empty when refused. */
  pages: string[][][];
  /** Descriptor for "new document from labels". */
  document: {
    kind: 'labels-document';
    labelId: string;
    vendor: string;
    product: string;
    columns: number;
    rows: number;
    pageCount: number;
  } | null;
  issues: string[];
}

/**
 * Build the labels document plan: `sheet` flows addresses across
 * pages, `full-page-same` repeats one address in every cell,
 * `single` places one address at a 1-based row/column (out of
 * range refuses by name with no pages).
 */
export function labelsDocumentPlan(input: unknown): LabelsDocumentPlan {
  const raw = isRecord(input) ? input : {};
  const { options, issues } = normalizeLabelOptions(raw.options ?? raw);
  const mode: LabelsMode =
    raw.mode === 'full-page-same' || raw.mode === 'single' ? raw.mode : 'sheet';
  if (
    raw.mode !== undefined &&
    raw.mode !== 'sheet' &&
    raw.mode !== 'full-page-same' &&
    raw.mode !== 'single'
  ) {
    issues.push('unknown-labels-mode');
  }
  const addresses = (Array.isArray(raw.addresses) ? raw.addresses : [raw.address])
    .slice(0, MAX_ADDRESSES)
    .map((address) => cleanText(address))
    .filter(Boolean);
  const label = options?.label ?? null;
  const cellsPerPage = label ? label.columns * label.rows : 0;
  let pages: string[][][] = [];
  if (label && addresses.length === 0) issues.push('missing-label-address');
  if (label && addresses.length > 0) {
    if (mode === 'single') {
      const single = isRecord(raw.single) ? raw.single : {};
      const row = cleanNumber(single.row);
      const column = cleanNumber(single.column);
      if (
        row === null ||
        column === null ||
        !Number.isInteger(row) ||
        !Number.isInteger(column) ||
        row < 1 ||
        row > label.rows ||
        column < 1 ||
        column > label.columns
      ) {
        issues.push('single-label-out-of-range');
      } else {
        pages = [labelSheet(label, addresses, { single: { row, column } })];
      }
    } else if (mode === 'full-page-same') {
      const address = addresses[0] as string;
      pages = [labelSheet(label, Array<string>(cellsPerPage).fill(address))];
    } else {
      for (let start = 0; start < addresses.length; start += cellsPerPage) {
        pages.push(labelSheet(label, addresses.slice(start, start + cellsPerPage)));
      }
    }
  }
  return {
    label,
    printerType: options?.printerType ?? null,
    mode,
    cellsPerPage,
    pages,
    document:
      label && pages.length > 0
        ? {
            kind: 'labels-document',
            labelId: label.id,
            vendor: label.vendor,
            product: label.product,
            columns: label.columns,
            rows: label.rows,
            pageCount: pages.length,
          }
        : null,
    issues,
  };
}

/** Catalogue for the Envelopes/Labels options dialogs. */
export function envelopesLabelsCatalogue() {
  return {
    envelopes: ENVELOPES,
    labels: LABELS,
    vendors: [...new Set(LABELS.map((label) => label.vendor))],
    printerTypes: [...PRINTER_TYPES],
    feed: {
      methods: [...FEED_METHODS],
      faces: [...FEED_FACES],
      positions: [...FEED_POSITIONS],
      rotations: [...FEED_ROTATIONS],
    },
    modes: ['sheet', 'full-page-same', 'single'] as LabelsMode[],
    statusOnly: ['print'],
  };
}
