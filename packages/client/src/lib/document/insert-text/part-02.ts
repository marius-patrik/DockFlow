/** Part 2 of 2 — split from ../insert-text.ts; entry re-exports all parts. */
import type { DocumentTextObject } from './part-01';
import {
  clamp,
  newTextObjectId,
  normalizeTextObject,
  pick,
  slugId,
  text,
  textBoxCapacity,
} from './part-01';

export function linkTextBoxes(
  objects: DocumentTextObject[],
  fromId: string,
  toId: string,
): DocumentTextObject[] {
  if (fromId === toId) return objects;
  const from = objects.find((item) => item.id === fromId);
  const to = objects.find((item) => item.id === toId);
  if (!from || !to || from.nextId || to.previousId) return objects;
  // Refuse cycles: walking forward from `to` must not reach `from`.
  let cursor: DocumentTextObject | undefined = to;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.id === fromId) return objects;
    seen.add(cursor.id);
    cursor = objects.find((item) => item.id === cursor?.nextId);
  }
  return objects.map((item) =>
    item.id === fromId
      ? { ...item, nextId: toId }
      : item.id === toId
        ? { ...item, previousId: fromId }
        : item,
  );
}

export function breakTextBoxLink(objects: DocumentTextObject[], id: string): DocumentTextObject[] {
  const target = objects.find((item) => item.id === id);
  if (!target) return objects;
  return objects.map((item) => {
    if (item.id === id) return { ...item, nextId: null, previousId: null };
    if (item.id === target.nextId) return { ...item, previousId: null };
    if (item.id === target.previousId) return { ...item, nextId: null };
    return item;
  });
}

export function textBoxChain(objects: DocumentTextObject[], id: string): DocumentTextObject[] {
  const byId = new Map(objects.map((item) => [item.id, item]));
  let head = byId.get(id);
  if (!head) return [];
  const seenBack = new Set<string>();
  while (head.previousId && byId.has(head.previousId) && !seenBack.has(head.id)) {
    seenBack.add(head.id);
    head = byId.get(head.previousId) as DocumentTextObject;
  }
  const chain: DocumentTextObject[] = [];
  const seen = new Set<string>();
  let cursor: DocumentTextObject | undefined = head;
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    chain.push(cursor);
    cursor = cursor.nextId ? byId.get(cursor.nextId) : undefined;
  }
  return chain;
}

export interface LinkedFlowResult {
  /** Text rendered in each box, keyed by box id. */
  segments: Record<string, string>;
  /** Text that fits nowhere in the chain (never dropped silently). */
  overflow: string;
  capacities: Record<string, number>;
}

/** Distribute the head box's text across its linked chain. */
export function flowLinkedText(objects: DocumentTextObject[], headId: string): LinkedFlowResult {
  const chain = textBoxChain(objects, headId);
  const segments: Record<string, string> = {};
  const capacities: Record<string, number> = {};
  if (!chain.length) return { segments, overflow: '', capacities };
  let remaining = chain[0]!.text;
  for (const box of chain) {
    const capacity = textBoxCapacity(box);
    capacities[box.id] = capacity;
    if (remaining.length <= capacity) {
      segments[box.id] = remaining;
      remaining = '';
    } else {
      // Break at the last word boundary inside capacity when possible.
      const slice = remaining.slice(0, capacity);
      const boundary = slice.lastIndexOf(' ');
      const cut = boundary > capacity * 0.5 ? boundary : capacity;
      segments[box.id] = remaining.slice(0, cut);
      remaining = remaining.slice(cut).replace(/^ /, '');
    }
  }
  return { segments, overflow: remaining, capacities };
}

/* ---------------- Quick Parts / Building Blocks ---------------- */

export const BUILDING_BLOCK_CATEGORIES = [
  'autotext',
  'document-property',
  'field',
  'header',
  'footer',
  'cover',
  'table',
  'text-box',
] as const;
export type BuildingBlockCategory = (typeof BUILDING_BLOCK_CATEGORIES)[number];

export interface BuildingBlock {
  id: string;
  name: string;
  category: BuildingBlockCategory;
  description: string;
  /** Literal text, or a property/field key for those categories. */
  content: string;
  builtIn: boolean;
}

export const DOCUMENT_PROPERTIES = [
  'title',
  'author',
  'subject',
  'keywords',
  'category',
  'comments',
  'company',
  'manager',
] as const;

export const FIELD_TYPES = [
  'page',
  'numpages',
  'date',
  'time',
  'filename',
  'author',
  'title',
  'subject',
  'keywords',
  'comments',
] as const;

export const block = (
  id: string,
  name: string,
  category: BuildingBlockCategory,
  content: string,
  description = '',
): BuildingBlock => ({ id, name, category, content, description, builtIn: true });

export const BUILDING_BLOCKS: BuildingBlock[] = [
  block('autotext-address', 'Address', 'autotext', 'Street 1\nCity, ZIP'),
  block('autotext-closing', 'Closing', 'autotext', 'Kind regards,'),
  block('autotext-disclaimer', 'Disclaimer', 'autotext', 'This document is confidential.'),
  block('autotext-attention', 'Attention line', 'autotext', 'Attention: '),
  ...DOCUMENT_PROPERTIES.map((property) =>
    block(`property-${property}`, property, 'document-property', property),
  ),
  ...FIELD_TYPES.map((field) => block(`field-${field}`, field, 'field', field)),
  block('header-title-date', 'Title and date', 'header', '{title}\t{date}'),
  block('footer-page-x-of-y', 'Page X of Y', 'footer', 'Page {page} of {pages}'),
  block('cover-title', 'Cover title', 'cover', 'Document title\nSubtitle'),
  block('table-simple', 'Simple table', 'table', 'Column 1\tColumn 2\nValue\tValue'),
  block('textbox-sidebar', 'Sidebar text box', 'text-box', 'Sidebar'),
];

export function normalizeBuildingBlock(value: unknown): BuildingBlock {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const name = text(raw.name, 'Quick Part', 120).trim() || 'Quick Part';
  return {
    id: slugId(raw.id, slugId(name, 'quick-part')),
    name,
    category: pick(raw.category, BUILDING_BLOCK_CATEGORIES, 'autotext'),
    description: text(raw.description, '', 300),
    content: text(raw.content, '', 20_000),
    builtIn: raw.builtIn === true,
  };
}

export const fold = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchBuildingBlocks(
  blocks: BuildingBlock[],
  query = '',
  category: BuildingBlockCategory | 'all' = 'all',
): BuildingBlock[] {
  const needle = fold(query.trim());
  return blocks
    .map(normalizeBuildingBlock)
    .filter((item) => category === 'all' || item.category === category)
    .filter(
      (item) =>
        !needle ||
        fold(`${item.name} ${item.description} ${item.content} ${item.category}`).includes(needle),
    )
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

export function upsertBuildingBlock(
  blocks: BuildingBlock[],
  entry: BuildingBlock,
): BuildingBlock[] {
  const next = normalizeBuildingBlock({ ...entry, builtIn: false });
  const existing = blocks.findIndex((item) => item.id === next.id && !item.builtIn);
  if (existing >= 0) {
    return blocks.map((item, index) => (index === existing ? next : item));
  }
  let id = next.id;
  let suffix = 2;
  while (blocks.some((item) => item.id === id)) {
    id = `${next.id}-${suffix}`;
    suffix += 1;
  }
  return [...blocks, { ...next, id }];
}

export function deleteBuildingBlock(blocks: BuildingBlock[], id: string): BuildingBlock[] {
  return blocks.filter((item) => item.id !== id || item.builtIn);
}

export interface BuildingBlockContext {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string;
  category?: string;
  comments?: string;
  company?: string;
  manager?: string;
  filename?: string;
  page?: number;
  totalPages?: number;
  date?: string;
  locale?: string;
}

export function resolveField(field: string, context: BuildingBlockContext = {}): string {
  const date = context.date ? new Date(context.date) : new Date();
  switch (field) {
    case 'page':
      return String(context.page ?? 1);
    case 'numpages':
      return String(context.totalPages ?? 1);
    case 'date':
      return formatDateTime(date, 'date-long', context.locale);
    case 'time':
      return formatDateTime(date, 'time', context.locale);
    case 'filename':
      return context.filename ?? '';
    default:
      return String(context[field as keyof BuildingBlockContext] ?? '');
  }
}

export function resolveBuildingBlock(
  entry: BuildingBlock,
  context: BuildingBlockContext = {},
): string {
  const item = normalizeBuildingBlock(entry);
  if (item.category === 'document-property' || item.category === 'field') {
    return resolveField(item.content, context);
  }
  return item.content
    .replaceAll('{title}', context.title ?? '')
    .replaceAll('{author}', context.author ?? '')
    .replaceAll('{page}', String(context.page ?? 1))
    .replaceAll('{pages}', String(context.totalPages ?? 1))
    .replaceAll('{date}', resolveField('date', context));
}

/* ---------------- Date & time ---------------- */

export const DATE_TIME_FORMATS = [
  { id: 'date-long', label: '27 December 2026', options: { dateStyle: 'long' } },
  { id: 'date-full', label: 'Sunday, 27 December 2026', options: { dateStyle: 'full' } },
  { id: 'date-medium', label: '27 Dec 2026', options: { dateStyle: 'medium' } },
  { id: 'date-short', label: '27/12/2026', options: { dateStyle: 'short' } },
  { id: 'date-iso', label: '2026-12-27', options: null },
  { id: 'time', label: '14:30', options: { hour: '2-digit', minute: '2-digit' } },
  {
    id: 'time-seconds',
    label: '14:30:05',
    options: { hour: '2-digit', minute: '2-digit', second: '2-digit' },
  },
  {
    id: 'date-time',
    label: '27 December 2026 14:30',
    options: { dateStyle: 'long', hour: '2-digit', minute: '2-digit' },
  },
] as const;

export function formatDateTime(date: Date, formatId: string, locale = 'en-GB'): string {
  const format = DATE_TIME_FORMATS.find((item) => item.id === formatId) ?? DATE_TIME_FORMATS[0];
  if (format.id === 'date-iso') return date.toISOString().slice(0, 10);
  try {
    return new Intl.DateTimeFormat(locale, format.options as Intl.DateTimeFormatOptions).format(
      date,
    );
  } catch {
    return new Intl.DateTimeFormat('en-GB', format.options as Intl.DateTimeFormatOptions).format(
      date,
    );
  }
}

/** Field token inserted for update-automatically date/time. */
export function dateTimeFieldToken(formatId: string): string {
  return `{datetime:${DATE_TIME_FORMATS.some((item) => item.id === formatId) ? formatId : 'date-long'}}`;
}

export function resolveDateTimeTokens(value: string, date: Date, locale = 'en-GB'): string {
  return value.replace(/\{datetime:([a-z-]+)\}/g, (_match, formatId: string) =>
    formatDateTime(date, formatId, locale),
  );
}

/* ---------------- Signature / object / line ---------------- */

export function defaultSignatureLine(): DocumentTextObject {
  return normalizeTextObject({
    id: newTextObjectId('signature'),
    kind: 'signature',
    widthCm: 10,
    heightCm: 4,
    fillKind: 'none',
    outlineWidthPt: 0,
    text: '',
  });
}

export function signSignatureLine(
  object: DocumentTextObject,
  signedName: string,
  at: Date = new Date(),
): DocumentTextObject {
  return normalizeTextObject({
    ...object,
    signedName: signedName.trim().slice(0, 200),
    signedAt: signedName.trim() ? at.toISOString() : null,
  });
}

export const OBJECT_TYPES = [
  { id: 'document', label: 'Document' },
  { id: 'spreadsheet', label: 'Spreadsheet' },
  { id: 'chart', label: 'Chart' },
  { id: 'presentation', label: 'Presentation' },
  { id: 'image', label: 'Image' },
  { id: 'package', label: 'Package' },
] as const;

export function defaultEmbeddedObject(objectType = 'document'): DocumentTextObject {
  return normalizeTextObject({
    id: newTextObjectId('object'),
    kind: 'object',
    objectType,
    widthCm: 10,
    heightCm: 6,
    text: '',
    content: '',
  });
}

/** Convert an embedded object to another type, keeping its payload. */
export function convertEmbeddedObject(
  object: DocumentTextObject,
  objectType: string,
): DocumentTextObject {
  return normalizeTextObject({ ...object, kind: 'object', objectType });
}

export const HORIZONTAL_LINE_STYLES = [
  { id: 'solid', label: 'Solid', colour: '#404040', widthPt: 1 },
  { id: 'double', label: 'Double', colour: '#404040', widthPt: 2.25 },
  { id: 'dashed', label: 'Dashed', colour: '#808080', widthPt: 1 },
  { id: 'dotted', label: 'Dotted', colour: '#808080', widthPt: 1 },
  { id: 'accent', label: 'Accent', colour: '#2f5597', widthPt: 2.25 },
] as const;

export function horizontalLineObject(styleId = 'solid'): DocumentTextObject {
  const style =
    HORIZONTAL_LINE_STYLES.find((item) => item.id === styleId) ?? HORIZONTAL_LINE_STYLES[0];
  return normalizeTextObject({
    id: newTextObjectId('textbox'),
    kind: 'textbox',
    text: '',
    widthCm: 16,
    heightCm: 0.3,
    fillKind: 'solid',
    fill: style.colour,
    gradientTo: style.colour,
    outline: style.colour,
    outlineWidthPt: style.widthPt,
    outlineDash:
      style.id === 'double'
        ? 'double'
        : style.id === 'dashed'
          ? 'dashed'
          : style.id === 'dotted'
            ? 'dotted'
            : 'solid',
    marginTopCm: 0,
    marginBottomCm: 0,
    marginLeftCm: 0,
    marginRightCm: 0,
  });
}

/* ---------------- Drop cap ---------------- */

export const DROP_CAP_MODES = ['dropped', 'in-margin'] as const;
export type DropCapMode = (typeof DROP_CAP_MODES)[number];

export interface DropCap {
  mode: DropCapMode | null;
  lines: number;
  distanceCm: number;
  fontFamily: string;
}

export function normalizeDropCap(attrs: Record<string, unknown> | undefined): DropCap {
  return {
    mode: DROP_CAP_MODES.includes(attrs?.dropCapMode as DropCapMode)
      ? (attrs?.dropCapMode as DropCapMode)
      : null,
    lines: Math.round(clamp(attrs?.dropCapLines, 3, 1, 10)),
    distanceCm: clamp(attrs?.dropCapDistanceCm, 0.25, 0, 2),
    fontFamily: text(attrs?.dropCapFont, '', 100),
  };
}

export function dropCapAttrs(dropCap: DropCap | null): Record<string, unknown> {
  if (!dropCap?.mode) {
    return {
      dropCapMode: null,
      dropCapLines: null,
      dropCapDistanceCm: null,
      dropCapFont: null,
    };
  }
  return {
    dropCapMode: dropCap.mode,
    dropCapLines: dropCap.lines,
    dropCapDistanceCm: dropCap.distanceCm,
    dropCapFont: dropCap.fontFamily || null,
  };
}
