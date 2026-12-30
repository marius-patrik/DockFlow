import type { CadConstraint, CadSketchEntity } from '../cad-types';

/**
 * Undo/redo inside a sketch editing session (Fusion parity §3,
 * .agents/notes/requirements/fusion360.md "Undo/redo inside sketch
 * editing session"). Pure and stateless: the caller holds the history
 * state (the canvas keeps it for the session, or round-trips it
 * through cad.sketch.history) and every action returns the next
 * state. A snapshot is the whole sketch — entities plus constraints —
 * so undo restores dimensions and constraint glyphs together with
 * the geometry, never geometry alone.
 *
 * Rapid repeat edits carrying the same `coalesceKey` inside the
 * coalesce window (a drag, dimension typing) fold into the present
 * entry instead of stacking one undo step per intermediate pose:
 * one undo returns to the pose before the drag started.
 */

export interface SketchSnapshot {
  entities: CadSketchEntity[];
  constraints: CadConstraint[];
}

export interface SketchHistoryEntry extends SketchSnapshot {
  /** What the edit was ("Add line", "Drag point"); shown in undo menus. */
  label: string;
  coalesceKey?: string | undefined;
  atMs?: number | undefined;
}

export interface SketchHistoryState {
  /** Oldest first; the last entry is what undo restores next. */
  past: SketchHistoryEntry[];
  present: SketchHistoryEntry;
  /** Next redo first. */
  future: SketchHistoryEntry[];
}

export type SketchHistoryAction =
  | {
      kind: 'push';
      label: string;
      snapshot: SketchSnapshot;
      coalesceKey?: string | undefined;
      atMs?: number | undefined;
      /** Coalesce window for a matching key; default 800 ms. */
      coalesceWindowMs?: number | undefined;
    }
  | { kind: 'undo' }
  | { kind: 'redo' }
  | { kind: 'reset'; label: string; snapshot: SketchSnapshot };

export interface SketchHistoryResult {
  state: SketchHistoryState;
  /** False for a no-op (undo with empty past, push of identical pose…). */
  changed: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** Label undo would restore / redo would reapply; null when unavailable. */
  undoLabel: string | null;
  redoLabel: string | null;
}

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;
const DEFAULT_COALESCE_WINDOW_MS = 800;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const entryOf = (
  label: string,
  snapshot: SketchSnapshot,
  coalesceKey?: string,
  atMs?: number,
): SketchHistoryEntry => ({
  label: label.slice(0, 128),
  entities: clone(snapshot.entities),
  constraints: clone(snapshot.constraints),
  ...(coalesceKey !== undefined ? { coalesceKey } : {}),
  ...(atMs !== undefined && Number.isFinite(atMs) ? { atMs } : {}),
});

const samePose = (a: SketchSnapshot, b: SketchSnapshot): boolean =>
  JSON.stringify(a.entities) === JSON.stringify(b.entities) &&
  JSON.stringify(a.constraints) === JSON.stringify(b.constraints);

const result = (state: SketchHistoryState, changed: boolean): SketchHistoryResult => ({
  state,
  changed,
  canUndo: state.past.length > 0,
  canRedo: state.future.length > 0,
  undoLabel: state.past[state.past.length - 1]?.label ?? null,
  redoLabel: state.future[0]?.label ?? null,
});

/**
 * Apply one history action. `state: null` starts a session: push and
 * reset seed the present pose; undo/redo with no session are a no-op
 * over an empty sketch. `limit` caps the undo stack (oldest entries
 * drop first), clamped to 1..500.
 */
export function sketchEditHistory(
  state: SketchHistoryState | null,
  action: SketchHistoryAction,
  options?: { limit?: number | undefined },
): SketchHistoryResult {
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Math.floor(options?.limit ?? DEFAULT_LIMIT) || DEFAULT_LIMIT),
  );

  if (action.kind === 'reset' || state === null) {
    if (action.kind === 'push' || action.kind === 'reset') {
      return result(
        { past: [], present: entryOf(action.label, action.snapshot), future: [] },
        true,
      );
    }
    return result(
      { past: [], present: entryOf('', { entities: [], constraints: [] }), future: [] },
      false,
    );
  }

  switch (action.kind) {
    case 'push': {
      if (samePose(state.present, action.snapshot)) return result(clone(state), false);
      const windowMs = action.coalesceWindowMs ?? DEFAULT_COALESCE_WINDOW_MS;
      const coalesces =
        action.coalesceKey !== undefined &&
        action.coalesceKey === state.present.coalesceKey &&
        action.atMs !== undefined &&
        Number.isFinite(action.atMs) &&
        state.present.atMs !== undefined &&
        action.atMs - state.present.atMs >= 0 &&
        action.atMs - state.present.atMs <= windowMs;
      if (coalesces) {
        return result(
          {
            past: clone(state.past),
            present: entryOf(action.label, action.snapshot, action.coalesceKey, action.atMs),
            future: [],
          },
          true,
        );
      }
      const past = [...clone(state.past), clone(state.present)].slice(-limit);
      return result(
        {
          past,
          present: entryOf(action.label, action.snapshot, action.coalesceKey, action.atMs),
          future: [],
        },
        true,
      );
    }
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      if (!previous) return result(clone(state), false);
      return result(
        {
          past: clone(state.past.slice(0, -1)),
          present: clone(previous),
          future: [clone(state.present), ...clone(state.future)],
        },
        true,
      );
    }
    case 'redo': {
      const next = state.future[0];
      if (!next) return result(clone(state), false);
      return result(
        {
          past: [...clone(state.past), clone(state.present)].slice(-limit),
          present: clone(next),
          future: clone(state.future.slice(1)),
        },
        true,
      );
    }
  }
}
