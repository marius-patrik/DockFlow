import type { TiptapNode } from '../document-types';
import {
  CAPTION_NUMBER_FORMATS,
  type Caption,
  type CaptionNumberFormat,
  foldText,
  normalizeCaption,
} from './references';

/**
 * AutoCaption (Word parity §7): objects auto-captioned on insert, per
 * type. Pure engine over the Tiptap JSON document; caption numbering
 * stays derived by collectCaptions in references.ts, never stored.
 */

const str = (value: unknown, max = 2000): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export const AUTO_CAPTION_OBJECT_TYPES = [
  'table',
  'figure',
  'equation',
  'chart',
  'smartart',
  'shape',
] as const;
export type AutoCaptionObjectType = (typeof AUTO_CAPTION_OBJECT_TYPES)[number];

/** Editor node type -> AutoCaption object type. */
const AUTO_CAPTION_NODE_TYPES: Record<string, AutoCaptionObjectType> = {
  table: 'table',
  image: 'figure',
  picture: 'figure',
  equation: 'equation',
  documentChart: 'chart',
  documentSmartArt: 'smartart',
  documentShape: 'shape',
  documentDrawing: 'shape',
};

export interface AutoCaptionRule {
  enabled: boolean;
  label: string;
  position: 'above' | 'below';
  numberFormat: CaptionNumberFormat;
  includeChapter: boolean;
  chapterSeparator: '-' | '.' | ':' | '–';
  excludeLabel: boolean;
}

export type AutoCaptionSettings = Record<AutoCaptionObjectType, AutoCaptionRule>;

/** Word defaults: nothing auto-captioned until opted in per type; table
 * captions go above the object, every other type below it. */
export const DEFAULT_AUTO_CAPTION_SETTINGS: AutoCaptionSettings = {
  table: {
    enabled: false,
    label: 'Table',
    position: 'above',
    numberFormat: 'decimal',
    includeChapter: false,
    chapterSeparator: '-',
    excludeLabel: false,
  },
  figure: {
    enabled: false,
    label: 'Figure',
    position: 'below',
    numberFormat: 'decimal',
    includeChapter: false,
    chapterSeparator: '-',
    excludeLabel: false,
  },
  equation: {
    enabled: false,
    label: 'Equation',
    position: 'below',
    numberFormat: 'decimal',
    includeChapter: false,
    chapterSeparator: '-',
    excludeLabel: false,
  },
  chart: {
    enabled: false,
    label: 'Figure',
    position: 'below',
    numberFormat: 'decimal',
    includeChapter: false,
    chapterSeparator: '-',
    excludeLabel: false,
  },
  smartart: {
    enabled: false,
    label: 'Figure',
    position: 'below',
    numberFormat: 'decimal',
    includeChapter: false,
    chapterSeparator: '-',
    excludeLabel: false,
  },
  shape: {
    enabled: false,
    label: 'Figure',
    position: 'below',
    numberFormat: 'decimal',
    includeChapter: false,
    chapterSeparator: '-',
    excludeLabel: false,
  },
};

function normalizeAutoCaptionRule(value: unknown, fallback: AutoCaptionRule): AutoCaptionRule {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    enabled: v.enabled === true,
    label: str(v.label, 100).trim() || fallback.label,
    position: oneOf(v.position, ['above', 'below'] as const, fallback.position),
    numberFormat: oneOf(v.numberFormat, CAPTION_NUMBER_FORMATS, fallback.numberFormat),
    includeChapter: v.includeChapter === true,
    chapterSeparator: oneOf(
      v.chapterSeparator,
      ['-', '.', ':', '–'] as const,
      fallback.chapterSeparator,
    ),
    excludeLabel: v.excludeLabel === true,
  };
}

/**
 * Junk-tolerant AutoCaption settings: a record keyed by object type, or
 * an array of `{ type, ...rule }` rows (the dialog's list shape).
 * Unknown types/keys are dropped; every type always resolves to a rule.
 */
export function normalizeAutoCaptionSettings(value: unknown): AutoCaptionSettings {
  const rows = new Map<string, unknown>();
  if (Array.isArray(value)) {
    for (const row of value.slice(0, 50)) {
      const v = (row ?? {}) as Record<string, unknown>;
      const type = str(v.type ?? v.objectType, 50);
      if (type) rows.set(type, v);
    }
  } else if (value && typeof value === 'object') {
    for (const [type, rule] of Object.entries(value as Record<string, unknown>)) {
      rows.set(type, rule);
    }
  }
  const settings = {} as AutoCaptionSettings;
  for (const type of AUTO_CAPTION_OBJECT_TYPES) {
    settings[type] = normalizeAutoCaptionRule(rows.get(type), DEFAULT_AUTO_CAPTION_SETTINGS[type]);
  }
  return settings;
}

/** Caption text seeded from the object: alt text, then title, then a
 * humanised file-name stem. Blank when the object carries none. */
function autoCaptionText(attrs: Record<string, unknown>): string {
  const direct = [attrs.altText, attrs.alt, attrs.title]
    .map((candidate) => str(candidate, 2000).trim())
    .find(Boolean);
  if (direct) return direct;
  const name = str(attrs.name ?? attrs.filename, 500).trim();
  if (!name) return '';
  return name
    .replace(/\.[a-z0-9]{1,10}$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2000);
}

export interface AutoCaptionPlan {
  objectType: AutoCaptionObjectType | null;
  /** Caption node attrs to insert, or null when no caption is due. */
  caption: Omit<Caption, 'display' | 'number' | 'chapter'> | null;
  reason: 'unknown-object' | 'disabled' | null;
}

/**
 * The caption due for one inserted object (an editor node, or a
 * `{ type, attrs }` / `{ objectType, altText, title, name }` descriptor).
 */
export function autoCaptionForObject(object: unknown, settings?: unknown): AutoCaptionPlan {
  const v = (object ?? {}) as Record<string, unknown>;
  const rawType = str(v.objectType ?? v.type, 50);
  const objectType =
    AUTO_CAPTION_NODE_TYPES[rawType] ??
    (AUTO_CAPTION_OBJECT_TYPES.includes(rawType as AutoCaptionObjectType)
      ? (rawType as AutoCaptionObjectType)
      : null);
  if (!objectType) return { objectType: null, caption: null, reason: 'unknown-object' };
  const rule = normalizeAutoCaptionSettings(settings)[objectType];
  if (!rule.enabled) return { objectType, caption: null, reason: 'disabled' };
  const attrs: Record<string, unknown> = {
    ...((v.attrs ?? {}) as Record<string, unknown>),
  };
  for (const key of ['altText', 'alt', 'title', 'name', 'filename'] as const) {
    if (v[key] !== undefined) attrs[key] = v[key];
  }
  return {
    objectType,
    reason: null,
    caption: {
      label: rule.label,
      text: autoCaptionText(attrs),
      position: rule.position,
      numberFormat: rule.numberFormat,
      includeChapter: rule.includeChapter,
      chapterSeparator: rule.chapterSeparator,
      excludeLabel: rule.excludeLabel,
    },
  };
}

export interface AutoCaptionResult {
  doc: TiptapNode;
  added: Array<{
    objectType: AutoCaptionObjectType;
    label: string;
    position: 'above' | 'below';
    text: string;
  }>;
  /** Objects left alone because an adjacent caption already covers them. */
  skippedExisting: number;
  /** Objects inline in running text, where a block caption cannot go. */
  skippedInline: number;
}

/**
 * Caption every enabled-type object in the document that has no adjacent
 * caption with the rule's label yet (either side, so a hand-placed
 * caption is never duplicated). Idempotent: a second run adds nothing.
 * Objects wrapped alone in a paragraph are captioned outside it; objects
 * inline in running text and anything inside a table are left alone.
 * The input document is not mutated.
 */
const isCoveringCaption = (node: TiptapNode | undefined, label: string): boolean =>
  node?.type === 'documentCaption' &&
  foldText(normalizeCaption(node.attrs).label) === foldText(label);

/** Enabled-type objects inline in a paragraph's running text. */
function inlineCaptionableCount(paragraph: TiptapNode, settings: AutoCaptionSettings): number {
  return (paragraph.content ?? []).filter(
    (inline) => autoCaptionForObject(inline, settings).caption,
  ).length;
}

export function applyAutoCaptions(doc: TiptapNode, settings?: unknown): AutoCaptionResult {
  const resolved = normalizeAutoCaptionSettings(settings);
  const result: AutoCaptionResult = {
    doc: JSON.parse(JSON.stringify(doc)) as TiptapNode,
    added: [],
    skippedExisting: 0,
    skippedInline: 0,
  };

  const captionNode = (plan: AutoCaptionPlan): TiptapNode => ({
    type: 'documentCaption',
    attrs: { ...(plan.caption as Record<string, unknown>) },
  });
  const visit = (parent: TiptapNode): void => {
    if (!parent.content) return;
    const next: TiptapNode[] = [];
    parent.content.forEach((child, index) => {
      // An object alone in a paragraph is captioned outside the paragraph;
      // the same object among running text cannot take a block caption.
      const sole =
        child.type === 'paragraph' && child.content?.length === 1 ? child.content[0] : undefined;
      if (child.type === 'paragraph' && !sole) {
        result.skippedInline += inlineCaptionableCount(child, resolved);
        next.push(child);
        return;
      }
      const object = sole ?? child;
      const plan = autoCaptionForObject(object, resolved);
      if (!plan.caption || !plan.objectType) {
        if (child.type !== 'table' && child.type !== 'documentCaption') visit(child);
        next.push(child);
        return;
      }
      const before = parent.content?.[index - 1];
      const after = parent.content?.[index + 1];
      if (
        isCoveringCaption(before, plan.caption.label) ||
        isCoveringCaption(after, plan.caption.label)
      ) {
        result.skippedExisting += 1;
        next.push(child);
        return;
      }
      if (plan.caption.position === 'above') next.push(captionNode(plan), child);
      else next.push(child, captionNode(plan));
      result.added.push({
        objectType: plan.objectType,
        label: plan.caption.label,
        position: plan.caption.position,
        text: plan.caption.text,
      });
    });
    parent.content = next;
  };
  visit(result.doc);
  return result;
}
