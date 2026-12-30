/**
 * Document §8 Mailings preview navigation engine
 * (.agents/notes/requirements/document-mailings.md).
 * Pure and junk-tolerant: first/previous/next/last and go-to-record
 * movement over the included recipients only, so previewing a merge
 * never lands on an excluded record. Movement clamps at both ends
 * (no wrap); a stale or excluded current index snaps to the nearest
 * included record at or after it, else the last included record.
 */

import { normalizeRecipientTable, type RecipientTable } from './mailings';

export type PreviewMove = 'first' | 'previous' | 'next' | 'last';

export interface PreviewState {
  /** Index into table.records, or null when nothing is included. */
  index: number | null;
  /** 1-based position among included records; 0 when index is null. */
  position: number;
  /** Number of included records. */
  total: number;
  canPrevious: boolean;
  canNext: boolean;
}

/** Indices of the included records, in table order. */
export function previewIndices(table: RecipientTable): number[] {
  const normalized = normalizeRecipientTable(table);
  return normalized.records.flatMap((_, i) => (normalized.included[i] ? [i] : []));
}

function stateAt(indices: number[], slot: number): PreviewState {
  const index = indices[slot];
  if (index === undefined)
    return { index: null, position: 0, total: indices.length, canPrevious: false, canNext: false };
  return {
    index,
    position: slot + 1,
    total: indices.length,
    canPrevious: slot > 0,
    canNext: slot < indices.length - 1,
  };
}

/** Slot of the included record a (possibly stale/excluded) index snaps to. */
function snapSlot(indices: number[], current: unknown): number {
  if (indices.length === 0) return -1;
  const wanted =
    typeof current === 'number' && Number.isFinite(current) ? Math.trunc(current) : null;
  if (wanted === null) return 0;
  const atOrAfter = indices.findIndex((i) => i >= wanted);
  return atOrAfter === -1 ? indices.length - 1 : atOrAfter;
}

/** Preview state for a current record index (junk/excluded snaps, see header). */
export function previewState(table: RecipientTable, current?: unknown): PreviewState {
  const indices = previewIndices(table);
  return stateAt(indices, snapSlot(indices, current));
}

/** Move the preview; `goTo` is a 1-based position among included records. */
export function previewMove(
  table: RecipientTable,
  current: unknown,
  move: PreviewMove | { goTo: unknown },
): PreviewState {
  const indices = previewIndices(table);
  if (indices.length === 0) return stateAt(indices, -1);
  const slot = snapSlot(indices, current);
  if (typeof move === 'object') {
    const goTo = move.goTo;
    const wanted = typeof goTo === 'number' && Number.isFinite(goTo) ? Math.trunc(goTo) - 1 : slot;
    return stateAt(indices, Math.min(indices.length - 1, Math.max(0, wanted)));
  }
  switch (move) {
    case 'first':
      return stateAt(indices, 0);
    case 'previous':
      return stateAt(indices, Math.max(0, slot - 1));
    case 'next':
      return stateAt(indices, Math.min(indices.length - 1, slot + 1));
    case 'last':
      return stateAt(indices, indices.length - 1);
  }
}

/** The record being previewed, with its navigation state; null if none included. */
export function previewRecord(
  table: RecipientTable,
  current?: unknown,
): { state: PreviewState; record: Record<string, string> } | null {
  const normalized = normalizeRecipientTable(table);
  const state = previewState(normalized, current);
  if (state.index === null) return null;
  return { state, record: normalized.records[state.index] as Record<string, string> };
}
