/**
 * Document §2 Home Format Painter engine: single-use and
 * double-click-locked copying of character formatting, plus
 * paragraph formatting when the source selection includes the
 * paragraph mark (Word behaviour). Pure functions; the editor
 * supplies the source/target formatting and applies the returned
 * formatting to the painted selection. The toolbar button, paint
 * cursor, drag selection, and Escape handling remain panel wiring.
 */

import { type CharacterFormat, normalizeCharacterFormat } from './character-format';
import { normalizeParagraphFormat, type ParagraphFormat } from './paragraph-format';

export type FormatPainterMode = 'off' | 'single' | 'locked';

export interface FormatPainterSnapshot {
  character: CharacterFormat;
  /** Null when the source selection excluded the paragraph mark. */
  paragraph: ParagraphFormat | null;
}

export interface FormatPainterState {
  mode: FormatPainterMode;
  snapshot: FormatPainterSnapshot | null;
  /** Paints completed since the painter was first armed. */
  applications: number;
}

export interface FormatPainterSource {
  character?: Partial<CharacterFormat> | null;
  paragraph?: Partial<ParagraphFormat> | null;
  /** Word copies paragraph formatting only with the paragraph mark. */
  includesParagraphMark?: boolean;
}

export interface FormatPainterTarget {
  character?: Partial<CharacterFormat> | null;
  paragraph?: Partial<ParagraphFormat> | null;
}

export interface FormatPainterResult {
  state: FormatPainterState;
  character: CharacterFormat;
  paragraph: ParagraphFormat;
  applied: boolean;
  /** Named refusal when the painter is not armed. */
  refusal?: string;
}

function copySnapshot(snapshot: FormatPainterSnapshot): FormatPainterSnapshot {
  return {
    character: { ...snapshot.character },
    paragraph: snapshot.paragraph
      ? {
          ...snapshot.paragraph,
          tabStops: snapshot.paragraph.tabStops
            ? snapshot.paragraph.tabStops.map((stop) => ({ ...stop }))
            : null,
        }
      : null,
  };
}

/** Capture and normalise the formatting a paint will copy. */
export function captureFormatPainter(source: FormatPainterSource): FormatPainterSnapshot {
  return {
    character: normalizeCharacterFormat(
      source.character as Record<string, unknown> | null | undefined,
    ),
    paragraph: source.includesParagraphMark
      ? normalizeParagraphFormat(source.paragraph as Record<string, unknown> | undefined)
      : null,
  };
}

export function idleFormatPainter(applications = 0): FormatPainterState {
  return { mode: 'off', snapshot: null, applications };
}

export function isFormatPainterArmed(state: FormatPainterState): boolean {
  return state.mode !== 'off' && state.snapshot !== null;
}

/**
 * Press the Format Painter button: one click arms a single paint,
 * a double click locks it for repeated paints, and pressing it
 * while armed turns it off again.
 */
export function pressFormatPainter(
  state: FormatPainterState,
  source: FormatPainterSource,
  clicks: 1 | 2,
): FormatPainterState {
  if (isFormatPainterArmed(state)) return idleFormatPainter(state.applications);
  return {
    mode: clicks === 2 ? 'locked' : 'single',
    snapshot: captureFormatPainter(source),
    applications: state.applications,
  };
}

/** Escape / turning the painter off without painting. */
export function cancelFormatPainter(state: FormatPainterState): FormatPainterState {
  return idleFormatPainter(state.applications);
}

/**
 * Paint one target selection. Character formatting is replaced
 * wholesale (target-only formatting does not survive, as in Word);
 * paragraph formatting is replaced only when the snapshot carries
 * it. A single paint disarms; a locked painter stays armed and its
 * snapshot is never mutated by a painted target.
 */
export function applyFormatPainter(
  state: FormatPainterState,
  target: FormatPainterTarget,
): FormatPainterResult {
  const targetCharacter = normalizeCharacterFormat(
    target.character as Record<string, unknown> | null | undefined,
  );
  const targetParagraph = normalizeParagraphFormat(
    target.paragraph as Record<string, unknown> | undefined,
  );
  if (!isFormatPainterArmed(state) || !state.snapshot) {
    return {
      state,
      character: targetCharacter,
      paragraph: targetParagraph,
      applied: false,
      refusal: 'format-painter-not-armed',
    };
  }
  const snapshot = copySnapshot(state.snapshot);
  const applications = state.applications + 1;
  return {
    state:
      state.mode === 'locked'
        ? { mode: 'locked', snapshot: state.snapshot, applications }
        : idleFormatPainter(applications),
    character: snapshot.character,
    paragraph: snapshot.paragraph ?? targetParagraph,
    applied: true,
  };
}
