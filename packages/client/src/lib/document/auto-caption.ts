import type { TiptapNode } from '../document-types';
import {
  CAPTION_NUMBER_FORMATS,
  type Caption,
  type CaptionNumberFormat,
  collectCaptions,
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
