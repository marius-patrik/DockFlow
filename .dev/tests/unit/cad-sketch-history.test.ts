import { describe, expect, test } from 'bun:test';
import {
  type SketchHistoryState,
  type SketchSnapshot,
  sketchEditHistory,
} from '../../../packages/client/src/lib/cad/sketch-history';
import type { CadSketchEntity } from '../../../packages/client/src/lib/cad-types';

const line = (x2: number): CadSketchEntity => ({ type: 'line', x1: 0, y1: 0, x2, y2: 0 });
const snap = (x2: number): SketchSnapshot => ({
  entities: [line(x2)],
  constraints: [{ id: 'len', kind: 'length', entity: 0, value: x2 }],
});
const presentX = (state: SketchHistoryState) =>
  state.present.entities[0]?.type === 'line' ? state.present.entities[0].x2 : -1;

describe('cad sketch session undo/redo', () => {
  test('push, undo and redo walk entities and constraints together', () => {
    const seeded = sketchEditHistory(null, { kind: 'push', label: 'Add line', snapshot: snap(10) });
    expect(seeded.changed).toBe(true);
    expect(seeded.canUndo).toBe(false);

    const edited = sketchEditHistory(seeded.state, {
      kind: 'push',
      label: 'Set length',
      snapshot: snap(20),
    });
    expect(edited.canUndo).toBe(true);
    expect(edited.undoLabel).toBe('Add line');

    const undone = sketchEditHistory(edited.state, { kind: 'undo' });
    expect(presentX(undone.state)).toBe(10);
    expect(undone.state.present.constraints).toEqual([
      { id: 'len', kind: 'length', entity: 0, value: 10 },
    ]);
    expect(undone.canRedo).toBe(true);
    expect(undone.redoLabel).toBe('Set length');

    const redone = sketchEditHistory(undone.state, { kind: 'redo' });
    expect(presentX(redone.state)).toBe(20);
    expect(redone.canRedo).toBe(false);
  });

  test('a new edit after undo clears the redo stack', () => {
    let state = sketchEditHistory(null, { kind: 'push', label: 'a', snapshot: snap(1) }).state;
    state = sketchEditHistory(state, { kind: 'push', label: 'b', snapshot: snap(2) }).state;
    state = sketchEditHistory(state, { kind: 'undo' }).state;
    const branched = sketchEditHistory(state, { kind: 'push', label: 'c', snapshot: snap(3) });
    expect(branched.canRedo).toBe(false);
    expect(branched.state.future).toEqual([]);
    expect(presentX(sketchEditHistory(branched.state, { kind: 'undo' }).state)).toBe(1);
  });

  test('identical push and empty undo/redo are no-ops', () => {
    const seeded = sketchEditHistory(null, { kind: 'push', label: 'a', snapshot: snap(5) });
    const same = sketchEditHistory(seeded.state, { kind: 'push', label: 'a', snapshot: snap(5) });
    expect(same.changed).toBe(false);
    expect(same.state.past).toEqual([]);
    expect(sketchEditHistory(seeded.state, { kind: 'undo' }).changed).toBe(false);
    expect(sketchEditHistory(seeded.state, { kind: 'redo' }).changed).toBe(false);
    const noSession = sketchEditHistory(null, { kind: 'undo' });
    expect(noSession.changed).toBe(false);
    expect(noSession.state.present.entities).toEqual([]);
  });

  test('coalesced drag poses fold into one undo step', () => {
    let state = sketchEditHistory(null, {
      kind: 'push',
      label: 'Add line',
      snapshot: snap(10),
    }).state;
    state = sketchEditHistory(state, {
      kind: 'push',
      label: 'Drag point',
      snapshot: snap(11),
      coalesceKey: 'drag:0:end',
      atMs: 1000,
    }).state;
    state = sketchEditHistory(state, {
      kind: 'push',
      label: 'Drag point',
      snapshot: snap(12),
      coalesceKey: 'drag:0:end',
      atMs: 1200,
    }).state;
    const settled = sketchEditHistory(state, {
      kind: 'push',
      label: 'Drag point',
      snapshot: snap(13),
      coalesceKey: 'drag:0:end',
      atMs: 1400,
    });
    expect(settled.state.past).toHaveLength(1);
    expect(presentX(sketchEditHistory(settled.state, { kind: 'undo' }).state)).toBe(10);

    // A later drag with the same key, outside the window, is its own step.
    const later = sketchEditHistory(settled.state, {
      kind: 'push',
      label: 'Drag point',
      snapshot: snap(14),
      coalesceKey: 'drag:0:end',
      atMs: 5000,
    });
    expect(later.state.past).toHaveLength(2);
  });

  test('limit caps the undo stack, oldest dropping first', () => {
    let state = sketchEditHistory(null, { kind: 'push', label: 's0', snapshot: snap(0) }).state;
    for (let i = 1; i <= 5; i++) {
      state = sketchEditHistory(
        state,
        { kind: 'push', label: `s${i}`, snapshot: snap(i) },
        { limit: 2 },
      ).state;
    }
    expect(state.past.map((entry) => entry.label)).toEqual(['s3', 's4']);
    const undone = sketchEditHistory(sketchEditHistory(state, { kind: 'undo' }).state, {
      kind: 'undo',
    });
    expect(presentX(undone.state)).toBe(3);
    expect(undone.canUndo).toBe(false);
  });

  test('reset reseeds the session and snapshots are isolated copies', () => {
    const snapshot = snap(7);
    let state = sketchEditHistory(null, { kind: 'push', label: 'a', snapshot }).state;
    state = sketchEditHistory(state, { kind: 'push', label: 'b', snapshot: snap(8) }).state;
    // Mutating the caller's snapshot never reaches stored history.
    (snapshot.entities[0] as { x2: number }).x2 = 999;
    expect(presentX(sketchEditHistory(state, { kind: 'undo' }).state)).toBe(7);

    const reset = sketchEditHistory(state, {
      kind: 'reset',
      label: 'Open sketch',
      snapshot: snap(1),
    });
    expect(reset.canUndo).toBe(false);
    expect(reset.canRedo).toBe(false);
    expect(presentX(reset.state)).toBe(1);
  });
});
