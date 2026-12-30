import type { TiptapNode } from '../document-types';
import {
  CAPTION_NUMBER_FORMATS,
  type Caption,
  type CaptionNumberFormat,
  collectCaptions,
  foldText,
  normalizeCaption,
} from './references';

/**
 * AutoCaption (Word parity §7 References → Captions): per-object-type
 * rules deciding whether inserting an object also inserts a caption,
 * and with which label/position/numbering. Pure engine over the
 * Tiptap JSON document; the caption itself is the existing
 * `documentCaption` node, so numbering stays derived by
 * `collectCaptions` and no second caption model exists.
 * Contract: .agents/notes/requirements/document-references.md.
 */

export const AUTO_CAPTION_OBJECT_TYPES = [
  'table',
  'picture',
  'equation',
  'chart',
  'shape',
  'smartart',
  'text-box',
  'ole-object',
] as const;
export type AutoCaptionObjectType = (typeof AUTO_CAPTION_OBJECT_TYPES)[number];

/** Editor node types that count as each captionable object type. */
export const AUTO_CAPTION_NODE_TYPES: Record<AutoCaptionObjectType, readonly string[]> = {
  table: ['table'],
  picture: ['image', 'picture', 'documentPicture'],
  equation: ['equation', 'documentEquation', 'mathBlock'],
  chart: ['chart', 'documentChart'],
  shape: ['shape', 'drawing', 'documentShape'],
  smartart: ['smartArt', 'documentSmartArt'],
  'text-box': ['textBox', 'documentTextBox'],
  'ole-object': ['oleObject', 'embeddedObject'],
};

export interface AutoCaptionRule {
  objectType: AutoCaptionObjectType;
  enabled: boolean;
  label: string;
  position: 'above' | 'below';
  numberFormat: CaptionNumberFormat;
  includeChapter: boolean;
  chapterSeparator: '-' | '.' | ':' | '–';
  excludeLabel: boolean;
}

const DEFAULT_LABELS: Record<
  AutoCaptionObjectType,
  { label: string; position: 'above' | 'below' }
> = {
  table: { label: 'Table', position: 'above' },
  picture: { label: 'Figure', position: 'below' },
  equation: { label: 'Equation', position: 'below' },
  chart: { label: 'Figure', position: 'below' },
  shape: { label: 'Figure', position: 'below' },
  smartart: { label: 'Figure', position: 'below' },
  'text-box': { label: 'Figure', position: 'below' },
  'ole-object': { label: 'Figure', position: 'below' },
};

/** Word ships every AutoCaption type unchecked. */
export function defaultAutoCaptionRules(): AutoCaptionRule[] {
  return AUTO_CAPTION_OBJECT_TYPES.map((objectType) => ({
    objectType,
    enabled: false,
    ...DEFAULT_LABELS[objectType],
    numberFormat: 'decimal',
    includeChapter: false,
    chapterSeparator: '-',
    excludeLabel: false,
  }));
}

const isObjectType = (value: unknown): value is AutoCaptionObjectType =>
  AUTO_CAPTION_OBJECT_TYPES.includes(value as AutoCaptionObjectType);

/**
 * Junk-tolerant normalisation at the persistence boundary: unknown
 * object types and unknown keys drop, a repeated type keeps its last
 * rule, missing types fall back to the unchecked defaults, and the
 * result is always the full catalogue in catalogue order.
 */
export function normalizeAutoCaptionRules(value: unknown): AutoCaptionRule[] {
  const rules = new Map(defaultAutoCaptionRules().map((rule) => [rule.objectType, rule]));
  if (Array.isArray(value)) {
    for (const entry of value) {
      const v = (entry ?? {}) as Record<string, unknown>;
      if (!isObjectType(v.objectType)) continue;
      const base = normalizeCaption({
        label: typeof v.label === 'string' && v.label.trim() ? v.label.trim() : undefined,
        position: v.position,
        numberFormat: v.numberFormat,
        includeChapter: v.includeChapter,
        chapterSeparator: v.chapterSeparator,
        excludeLabel: v.excludeLabel,
      });
      rules.set(v.objectType, {
        objectType: v.objectType,
        enabled: v.enabled === true,
        label:
          typeof v.label === 'string' && v.label.trim()
            ? base.label
            : DEFAULT_LABELS[v.objectType].label,
        position:
          v.position === 'above' || v.position === 'below'
            ? base.position
            : DEFAULT_LABELS[v.objectType].position,
        numberFormat: CAPTION_NUMBER_FORMATS.includes(base.numberFormat)
          ? base.numberFormat
          : 'decimal',
        includeChapter: base.includeChapter,
        chapterSeparator: base.chapterSeparator,
        excludeLabel: base.excludeLabel,
      });
    }
  }
  return AUTO_CAPTION_OBJECT_TYPES.map((objectType) => rules.get(objectType) as AutoCaptionRule);
}

export type AutoCaptionRefusal =
  | 'unknown-object-type'
  | 'empty-label'
  | 'disabled'
  | 'invalid-path'
  | 'not-captionable'
  | 'already-captioned';

export type AutoCaptionResult<T> =
  { ok: true; value: T } | { ok: false; reason: AutoCaptionRefusal };

/** Apply one dialog edit; invalid edits refuse by name, never coerce. */
export function setAutoCaptionRule(
  rules: readonly AutoCaptionRule[],
  patch: Partial<Omit<AutoCaptionRule, 'objectType'>> & { objectType: string },
): AutoCaptionResult<AutoCaptionRule[]> {
  if (!isObjectType(patch.objectType)) return { ok: false, reason: 'unknown-object-type' };
  if (patch.label !== undefined && !patch.label.trim()) return { ok: false, reason: 'empty-label' };
  const next = normalizeAutoCaptionRules(rules).map((rule) =>
    rule.objectType === patch.objectType
      ? (normalizeAutoCaptionRules([
          { ...rule, ...patch, label: patch.label?.trim() ?? rule.label },
        ]).find((candidate) => candidate.objectType === patch.objectType) as AutoCaptionRule)
      : rule,
  );
  return { ok: true, value: next };
}

/** Resolve an object type or a raw editor node type to its rule. */
export function resolveAutoCaptionRule(
  rules: readonly AutoCaptionRule[],
  objectOrNodeType: string,
): AutoCaptionRule | null {
  const normalized = normalizeAutoCaptionRules(rules);
  if (isObjectType(objectOrNodeType)) {
    return normalized.find((rule) => rule.objectType === objectOrNodeType) ?? null;
  }
  for (const objectType of AUTO_CAPTION_OBJECT_TYPES) {
    if (AUTO_CAPTION_NODE_TYPES[objectType].includes(objectOrNodeType)) {
      return normalized.find((rule) => rule.objectType === objectType) ?? null;
    }
  }
  return null;
}

function captionNode(rule: AutoCaptionRule, text: string): TiptapNode {
  return {
    type: 'documentCaption',
    attrs: {
      label: rule.label,
      text: text.slice(0, 2000),
      position: rule.position,
      numberFormat: rule.numberFormat,
      includeChapter: rule.includeChapter,
      chapterSeparator: rule.chapterSeparator,
      excludeLabel: rule.excludeLabel,
    },
  };
}

export interface AutoCaptionPlan {
  rule: AutoCaptionRule;
  caption: TiptapNode;
  /** Caption goes before (`above`) or after (`below`) the object. */
  placement: 'above' | 'below';
}

/** Decide the caption an insert would add, or refuse by name. */
export function planAutoCaption(
  rules: readonly AutoCaptionRule[],
  objectOrNodeType: string,
  text = '',
): AutoCaptionResult<AutoCaptionPlan> {
  const rule = resolveAutoCaptionRule(rules, objectOrNodeType);
  if (!rule) return { ok: false, reason: 'unknown-object-type' };
  if (!rule.enabled) return { ok: false, reason: 'disabled' };
  return { ok: true, value: { rule, caption: captionNode(rule, text), placement: rule.position } };
}

export interface AutoCaptionApplied {
  doc: TiptapNode;
  /** The inserted caption with its derived number/display. */
  caption: Caption;
  placement: 'above' | 'below';
}

/**
 * Insert the caption for the object at `path` (child indices from the
 * document root) as its sibling on the rule's side. The input document
 * is never mutated. An adjacent same-label caption on the placement
 * side refuses as `already-captioned`, so re-running on paste/retry
 * cannot stack duplicate captions.
 */
export function applyAutoCaption(
  doc: TiptapNode,
  rules: readonly AutoCaptionRule[],
  path: readonly number[],
  text = '',
): AutoCaptionResult<AutoCaptionApplied> {
  if (path.length === 0 || path.some((index) => !Number.isInteger(index) || index < 0)) {
    return { ok: false, reason: 'invalid-path' };
  }
  const next = JSON.parse(JSON.stringify(doc)) as TiptapNode;
  let parent = next;
  for (const index of path.slice(0, -1)) {
    const child = parent.content?.[index];
    if (!child) return { ok: false, reason: 'invalid-path' };
    parent = child;
  }
  const siblings = parent.content ?? [];
  const at = path[path.length - 1] as number;
  const object = siblings[at];
  if (!object) return { ok: false, reason: 'invalid-path' };
  const plan = planAutoCaption(rules, object.type, text);
  if (!plan.ok) {
    return {
      ok: false,
      reason: plan.reason === 'unknown-object-type' ? 'not-captionable' : plan.reason,
    };
  }
  const { caption, placement, rule } = plan.value;
  const neighbour = placement === 'above' ? siblings[at - 1] : siblings[at + 1];
  if (
    neighbour?.type === 'documentCaption' &&
    normalizeCaption(neighbour.attrs).label === rule.label
  ) {
    return { ok: false, reason: 'already-captioned' };
  }
  siblings.splice(placement === 'above' ? at : at + 1, 0, caption);
  parent.content = siblings;
  // The inserted caption's derived number: count captions up to it in
  // document order, then read that entry back from collectCaptions.
  let ordinal = -1;
  let seen = 0;
  const count = (node: TiptapNode): void => {
    if (node === caption) ordinal = seen;
    if (node.type === 'documentCaption') seen += 1;
    for (const child of node.content ?? []) count(child);
  };
  count(next);
  const derived = collectCaptions(next)[ordinal];
  if (!derived) return { ok: false, reason: 'invalid-path' };
  return { ok: true, value: { doc: next, caption: derived, placement } };
}

/**
 * Whole-document layer over the rules engine: settings as a record
 * keyed by object type (the catalogue/dialog shape), the caption due
 * for one object, and captioning every enabled-type object in a
 * document. Same rules, same caption node; numbering stays derived.
 */

export type AutoCaptionSettings = Record<
  AutoCaptionObjectType,
  Omit<AutoCaptionRule, 'objectType'>
>;

export const DEFAULT_AUTO_CAPTION_SETTINGS: AutoCaptionSettings = Object.fromEntries(
  defaultAutoCaptionRules().map(({ objectType, ...rule }) => [objectType, rule]),
) as AutoCaptionSettings;

/**
 * Junk-tolerant settings: a record keyed by object type, an array of
 * `{ type, ...rule }` rows, or a rules array. Unknown types/keys
 * drop; every type always resolves to a rule.
 */
export function normalizeAutoCaptionSettings(value: unknown): AutoCaptionSettings {
  const rows: unknown[] = [];
  if (Array.isArray(value)) {
    for (const row of value.slice(0, 50)) {
      const v = (row ?? {}) as Record<string, unknown>;
      rows.push({ ...v, objectType: v.objectType ?? v.type });
    }
  } else if (value && typeof value === 'object') {
    for (const [objectType, rule] of Object.entries(value as Record<string, unknown>)) {
      rows.push({ ...((rule ?? {}) as Record<string, unknown>), objectType });
    }
  }
  return Object.fromEntries(
    normalizeAutoCaptionRules(rows).map(({ objectType, ...rule }) => [objectType, rule]),
  ) as AutoCaptionSettings;
}

const settingsToRules = (settings: unknown): AutoCaptionRule[] =>
  AUTO_CAPTION_OBJECT_TYPES.map((objectType) => ({
    objectType,
    ...normalizeAutoCaptionSettings(settings)[objectType],
  }));

/** Caption text seeded from the object: alt text, then title, then a
 * humanised file-name stem. Blank when the object carries none. */
function autoCaptionText(attrs: Record<string, unknown>): string {
  const str = (candidate: unknown, max = 2000): string =>
    typeof candidate === 'string' ? candidate.slice(0, max) : '';
  const direct = [attrs.altText, attrs.alt, attrs.title]
    .map((candidate) => str(candidate).trim())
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

export interface AutoCaptionObjectPlan {
  objectType: AutoCaptionObjectType | null;
  /** Caption node attrs to insert, or null when no caption is due. */
  caption: Omit<Caption, 'display' | 'number' | 'chapter'> | null;
  reason: 'unknown-object' | 'disabled' | null;
}

/**
 * The caption due for one inserted object (an editor node, or a
 * `{ type, attrs }` / `{ objectType, altText, title, name }` descriptor).
 */
export function autoCaptionForObject(
  object: unknown,
  settings?: unknown,
): AutoCaptionObjectPlan {
  const v = (object ?? {}) as Record<string, unknown>;
  const rawType =
    typeof (v.objectType ?? v.type) === 'string' ? String(v.objectType ?? v.type) : '';
  const rule = resolveAutoCaptionRule(settingsToRules(settings), rawType);
  if (!rule) return { objectType: null, caption: null, reason: 'unknown-object' };
  if (!rule.enabled) return { objectType: rule.objectType, caption: null, reason: 'disabled' };
  const attrs: Record<string, unknown> = { ...((v.attrs ?? {}) as Record<string, unknown>) };
  for (const key of ['altText', 'alt', 'title', 'name', 'filename'] as const) {
    if (v[key] !== undefined) attrs[key] = v[key];
  }
  return {
    objectType: rule.objectType,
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

export interface AutoCaptionApplyResult {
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
 * Caption every enabled-type object in the document that has no
 * adjacent caption with the rule's label yet (either side, so a
 * hand-placed caption is never duplicated). Idempotent: a second run
 * adds nothing. Objects wrapped alone in a paragraph are captioned
 * outside it; objects inline in running text and anything inside a
 * table are left alone. The input document is not mutated.
 */
export function applyAutoCaptions(doc: TiptapNode, settings?: unknown): AutoCaptionApplyResult {
  const resolved = normalizeAutoCaptionSettings(settings);
  const result: AutoCaptionApplyResult = {
    doc: JSON.parse(JSON.stringify(doc)) as TiptapNode,
    added: [],
    skippedExisting: 0,
    skippedInline: 0,
  };
  const isCoveringCaption = (node: TiptapNode | undefined, label: string): boolean =>
    node?.type === 'documentCaption' &&
    foldText(normalizeCaption(node.attrs).label) === foldText(label);
  const visit = (parent: TiptapNode): void => {
    if (!parent.content) return;
    const next: TiptapNode[] = [];
    parent.content.forEach((child, index) => {
      // An object alone in a paragraph is captioned outside the
      // paragraph; the same object among running text cannot take a
      // block caption.
      const sole =
        child.type === 'paragraph' && child.content?.length === 1 ? child.content[0] : undefined;
      if (child.type === 'paragraph' && !sole) {
        result.skippedInline += (child.content ?? []).filter(
          (inline) => autoCaptionForObject(inline, resolved).caption,
        ).length;
        next.push(child);
        return;
      }
      const plan = autoCaptionForObject(sole ?? child, resolved);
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
      const caption: TiptapNode = {
        type: 'documentCaption',
        attrs: { ...plan.caption },
      };
      if (plan.caption.position === 'above') next.push(caption, child);
      else next.push(child, caption);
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
