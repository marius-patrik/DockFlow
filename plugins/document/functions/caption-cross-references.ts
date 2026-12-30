import type { TiptapNode } from '@dockflow/lib/document-types';
import { type Caption, collectCaptions, foldText, noteMark, walkNodes } from './references';

/**
 * References > Captions (Word parity §7): cross-reference to a caption.
 * Pure engine over the Tiptap JSON document: caption targets are
 * derived from `documentCaption` nodes in document order (the same
 * numbering `collectCaptions` derives, incl. chapter prefix, number
 * format and custom labels), never stored stale. A stored reference
 * keeps only the target anchor + insert mode, so refreshing after
 * captions are inserted, deleted or renumbered re-derives its text —
 * or reports the reference broken by name when its caption is gone.
 * Anchor identity: a caption node's stable `id` attr when present
 * (survives renumbering), else the positional label+number anchor.
 * Contract: .agents/requirements/document-references.md.
 */

export const CAPTION_CROSS_REFERENCE_MODES = [
  'entire-caption',
  'label-and-number',
  'caption-text',
  'above-below',
] as const;
export type CaptionCrossReferenceMode = (typeof CAPTION_CROSS_REFERENCE_MODES)[number];

export interface CaptionCrossReferenceTarget {
  /** Anchor id the inserted hyperlink points at (`#id`). */
  id: string;
  /** Caption label as authored, e.g. "Figure" or a custom label. */
  label: string;
  /** 1-based number among captions sharing the label. */
  number: number;
  /** Number as displayed, incl. chapter prefix / format, e.g. "2-3". */
  numberDisplay: string;
  /** Caption text without label and number. */
  text: string;
  /** Full derived caption display, e.g. "Figure 2-3: Diagram". */
  display: string;
  position: 'above' | 'below';
  excludeLabel: boolean;
  /** 0-based order among all captions in the document. */
  order: number;
}

export interface CaptionCrossReference {
  targetId: string;
  mode: CaptionCrossReferenceMode;
  /** Caption order at insert time, for the above/below mode. */
  insertOrder?: number;
}

export type CaptionCrossReferenceResolution =
  | { ok: true; target: CaptionCrossReferenceTarget; display: string }
  | { ok: false; targetId: string; error: 'caption-not-found'; display: string };

const slugifyLabel = (label: string): string =>
  foldText(label)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'caption';

function numberDisplayOf(caption: Caption): string {
  const formatted =
    caption.numberFormat === 'decimal'
      ? String(caption.number)
      : noteMark(
          caption.number - 1,
          caption.numberFormat === 'letter' ? 'letter' : caption.numberFormat,
        );
  return caption.includeChapter && caption.chapter > 0
    ? `${caption.chapter}${caption.chapterSeparator}${formatted}`
    : formatted;
}

/**
 * Every caption in the document as a cross-reference target, in
 * document order. `label` narrows to one caption label (Word's
 * reference-type picker); matching is case/diacritics-insensitive.
 */
export function collectCaptionCrossReferenceTargets(
  doc: TiptapNode,
  label?: string,
): CaptionCrossReferenceTarget[] {
  const wanted = label === undefined ? null : foldText(label.trim());
  const stableIds: string[] = [];
  walkNodes(doc, (node) => {
    if (node.type !== 'documentCaption') return;
    const id = node.attrs?.id;
    stableIds.push(typeof id === 'string' ? id.trim().slice(0, 100) : '');
  });
  return collectCaptions(doc)
    .map((caption, order) => ({
      id: stableIds[order]
        ? `caption-${stableIds[order]}`
        : `caption-${slugifyLabel(caption.label)}-${caption.number}`,
      label: caption.label,
      number: caption.number,
      numberDisplay: numberDisplayOf(caption),
      text: caption.text,
      display: caption.display,
      position: caption.position,
      excludeLabel: caption.excludeLabel,
      order,
    }))
    .filter((target) => wanted === null || foldText(target.label) === wanted);
}

/** Distinct caption labels present, in first-appearance order. */
export function captionCrossReferenceLabels(doc: TiptapNode): string[] {
  const labels: string[] = [];
  for (const target of collectCaptionCrossReferenceTargets(doc)) {
    if (!labels.some((label) => foldText(label) === foldText(target.label))) {
      labels.push(target.label);
    }
  }
  return labels;
}

/** Display text for an inserted caption cross-reference (Word modes). */
export function captionCrossReferenceDisplay(
  target: CaptionCrossReferenceTarget,
  mode: CaptionCrossReferenceMode,
  insertOrder?: number,
): string {
  const labelAndNumber = target.excludeLabel
    ? target.numberDisplay
    : `${target.label} ${target.numberDisplay}`;
  switch (mode) {
    case 'label-and-number':
      return labelAndNumber;
    case 'caption-text':
      return target.text || labelAndNumber;
    case 'above-below': {
      const where = insertOrder === undefined || target.order < insertOrder ? 'above' : 'below';
      return `${labelAndNumber} ${where}`;
    }
    default:
      return target.display;
  }
}

/**
 * Resolve one stored reference against the current document: the
 * display re-derives from the caption's current numbering, and a
 * reference whose caption was deleted resolves broken by name
 * (Word: "Error! Reference source not found.") instead of silently
 * keeping its stale text.
 */
export function resolveCaptionCrossReference(
  doc: TiptapNode,
  reference: CaptionCrossReference,
): CaptionCrossReferenceResolution {
  const target = collectCaptionCrossReferenceTargets(doc).find(
    (candidate) => candidate.id === reference.targetId,
  );
  if (!target) {
    return {
      ok: false,
      targetId: reference.targetId,
      error: 'caption-not-found',
      display: 'Error! Reference source not found.',
    };
  }
  return {
    ok: true,
    target,
    display: captionCrossReferenceDisplay(target, reference.mode, reference.insertOrder),
  };
}

/** Refresh every stored reference in one pass over the document. */
export function refreshCaptionCrossReferences(
  doc: TiptapNode,
  references: CaptionCrossReference[],
): CaptionCrossReferenceResolution[] {
  const targets = new Map(
    collectCaptionCrossReferenceTargets(doc).map((target) => [target.id, target]),
  );
  return references.map((reference) => {
    const target = targets.get(reference.targetId);
    if (!target) {
      return {
        ok: false as const,
        targetId: reference.targetId,
        error: 'caption-not-found' as const,
        display: 'Error! Reference source not found.',
      };
    }
    return {
      ok: true as const,
      target,
      display: captionCrossReferenceDisplay(target, reference.mode, reference.insertOrder),
    };
  });
}
