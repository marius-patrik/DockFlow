import { describe, expect, test } from 'bun:test';
import {
  appendEditLog,
  applyEdit,
  artHistoryPlan,
  blendHistoryBrush,
  captureSnapshot,
  clampHistoryOptions,
  createHistoryMachine,
  currentStateIndex,
  deleteSnapshot,
  deserializeHistory,
  duplicateState,
  formatEditLog,
  historyBrushSource,
  historyStateList,
  historySummary,
  jumpHistory,
  newDocumentFromSnapshot,
  normaliseLegacyHistory,
  purgeHistory,
  redoEdit,
  renameSnapshot,
  restoreSnapshot,
  searchHistoryCases,
  serializeHistory,
  setBrushSourceSnapshot,
  snapshotTrigger,
  stepHistory,
  toggleUndoRedo,
  undoEdit,
} from '@dockflow/plugin-image/functions/image-history';

const seeded = (options = {}) => {
  let machine = createHistoryMachine('open', 'Open', { autoFirstSnapshot: false, ...options });
  machine = applyEdit(machine, 'Brush', 'brushed');
  machine = applyEdit(machine, 'Levels', 'levelled');
  machine = applyEdit(machine, 'Crop', 'cropped');
  return machine;
};

describe('image history catalogue (§52)', () => {
  test('12 cases, handled/partial split, folded search', () => {
    expect(historySummary().total).toBe(12);
    expect(historySummary().handled + historySummary().partial).toBe(12);
    expect(searchHistoryCases('SNAPSHOT').map((entry) => entry.id)).toEqual([
      'snapshot-kinds',
      'auto-snapshot-save',
      'new-doc-duplicate',
      'history-art-brush',
      'purge-memory',
      'persistence-legacy',
    ]);
    expect(searchHistoryCases('purge').some((entry) => entry.id === 'purge-memory')).toBe(true);
    expect(searchHistoryCases('nonexistent-xyz')).toEqual([]);
  });
});

describe('history machine transitions', () => {
  test('state list, current index, clamped jump', () => {
    const machine = seeded();
    expect(historyStateList(machine).map((row) => row.label)).toEqual([
      'Open',
      'Brush',
      'Levels',
      'Crop',
    ]);
    expect(currentStateIndex(machine)).toBe(3);
    expect(jumpHistory(machine, -2).machine.present).toBe('brushed');
    expect(jumpHistory(machine, -99).moved).toBe(-3);
    expect(jumpHistory(undoEdit(machine), 99).moved).toBe(1);
  });

  test('toggle vs step, boundary no-ops', () => {
    const machine = seeded();
    expect(toggleUndoRedo(toggleUndoRedo(machine)).present).toBe('cropped');
    expect(stepHistory(machine, -2).present).toBe('brushed');
    expect(undoEdit(createHistoryMachine('open')).present).toBe('open');
    expect(redoEdit(machine).present).toBe('cropped');
  });

  test('cap eviction + preference clamp (partial vs 1000)', () => {
    let machine = createHistoryMachine(0, 'Open', { states: 3, autoFirstSnapshot: false });
    for (let value = 1; value <= 6; value++) machine = applyEdit(machine, `Edit ${value}`, value);
    expect(machine.past.length).toBe(3);
    expect(jumpHistory(machine, -99).machine.present).toBe(3);
    expect(clampHistoryOptions({ states: 1000 }).states).toBe(200);
    expect(clampHistoryOptions({ states: 0 }).states).toBe(1);
  });

  test('non-linear keeps branch, linear clears it', () => {
    expect(applyEdit(undoEdit(seeded()), 'Branch', 'b').future.length).toBe(0);
    const kept = applyEdit(undoEdit(seeded({ nonLinear: true })), 'Branch', 'b');
    expect(kept.future.length).toBe(1);
    expect(redoEdit(kept).present).toBe('cropped');
  });

  test('visibility undoable toggle', () => {
    const on = applyEdit(seeded(), 'Hide', 'hidden', { kind: 'visibility' });
    expect(on.past.length).toBe(4);
    const off = applyEdit(seeded({ visibilityUndoable: false }), 'Hide', 'hidden', {
      kind: 'visibility',
    });
    expect(off.past.length).toBe(3);
    expect(off.present).toBe('hidden');
  });

  test('immutability: transitions do not mutate the source machine', () => {
    const machine = seeded();
    undoEdit(machine);
    applyEdit(machine, 'More', 'more');
    expect(machine.present).toBe('cropped');
    expect(machine.past.length).toBe(3);
  });
});

describe('snapshots', () => {
  test('kinds, rename, brush source, restore, delete, cap', () => {
    let machine = seeded();
    machine = captureSnapshot(machine, { id: 'a', name: 'Full', kind: 'full', layerCount: 3 });
    machine = captureSnapshot(machine, { id: 'b', name: 'Merged', kind: 'merged', state: 'm' });
    machine = captureSnapshot(machine, { id: 'c', name: 'Layer', kind: 'layer', state: 'l' });
    machine = renameSnapshot(machine, 'b', 'Merged v2');
    machine = setBrushSourceSnapshot(machine, 'c');
    expect(machine.snapshots.map((entry) => entry.kind)).toEqual(['full', 'merged', 'layer']);
    expect(restoreSnapshot(machine, 'b').present).toBe('m');
    expect(deleteSnapshot(machine, 'a').snapshots.length).toBe(2);
    expect(() => restoreSnapshot(machine, 'missing')).toThrow();
    let capped = machine;
    for (let index = 0; index < 60; index++)
      capped = captureSnapshot(capped, { id: `s${index}`, name: `S${index}` });
    expect(capped.snapshots.length).toBe(50);
  });

  test('auto-first once + snapshot-on-save trigger', () => {
    let machine = createHistoryMachine('open', 'Open', { snapshotOnSave: true });
    expect(snapshotTrigger(machine, 'first-edit')).toBe(true);
    machine = applyEdit(applyEdit(machine, 'Brush', 'b'), 'Levels', 'l');
    expect(machine.snapshots.length).toBe(1);
    expect(machine.snapshots[0]?.state).toBe('open');
    expect(snapshotTrigger(machine, 'save')).toBe(true);
    expect(snapshotTrigger(seeded(), 'save')).toBe(false);
  });

  test('new document from snapshot + duplicate state', () => {
    const machine = captureSnapshot(seeded(), { id: 'a', name: 'Before crop' });
    const doc = newDocumentFromSnapshot(machine, 'a', 'doc-2');
    expect(doc.snapshots).toEqual([]);
    expect(doc.editLog[0]?.action).toContain('Before crop');
    expect(duplicateState(machine, 'doc-3').state).toBe('cropped');
    expect(() => newDocumentFromSnapshot(machine, 'x', 'doc-4')).toThrow();
  });
});

describe('brush source, purge, log, persistence', () => {
  test('brush source preference + blend + art plan', () => {
    const machine = setBrushSourceSnapshot(
      captureSnapshot(seeded(), { id: 'a', name: 'Source', state: 'src' }),
      'a',
    );
    expect(historyBrushSource(machine).kind).toBe('snapshot');
    expect(historyBrushSource(seeded()).kind).toBe('state');
    expect(historyBrushSource(purgeHistory(seeded(), 1).machine).kind).toBe('none');
    expect(blendHistoryBrush({ r: 0, g: 0, b: 0 }, { r: 200, g: 100, b: 50 }, 0.5, 0.5).r).toBe(50);
    const plan = artHistoryPlan({ style: 'dab', area: 0, tolerance: 100 });
    expect(plan.dabCount).toBe(0);
    expect(plan.paintFraction).toBe(0);
  });

  test('purge keeps present + snapshots, estimates reclaim', () => {
    const machine = captureSnapshot(undoEdit(seeded()), { id: 'a', name: 'Keep' });
    const purged = purgeHistory(machine, 1000);
    expect(purged.reclaimedBytes).toBe(3000);
    expect(purged.keptSnapshots).toBe(1);
    expect(purged.machine.present).toBe('levelled');
  });

  test('edit log cap + session/detailed formats', () => {
    let log = appendEditLog([], 'Brush', 't0');
    for (let index = 0; index < 600; index++) log = appendEditLog(log, `Edit ${index}`);
    expect(log.length).toBe(500);
    expect(formatEditLog([{ at: 't', action: 'Brush' }], 'session', 'metadata')).toContain(
      '1 entries',
    );
    expect(formatEditLog([{ at: 't', action: 'Brush' }], 'detailed', 'file')).toContain('Brush');
    expect(seeded().editLog.length).toBe(3);
  });

  test('persistence round-trip, legacy normalisation, corrupt fallback', () => {
    const machine = captureSnapshot(undoEdit(seeded()), { id: 'a', name: 'Keep' });
    const restored = deserializeHistory<string>(serializeHistory(machine), 'fallback');
    expect(restored.present).toBe('levelled');
    expect(restored.future.length).toBe(1);
    expect(restored.snapshots.length).toBe(1);
    const legacy = normaliseLegacyHistory<string>(
      { undo: [{ updatedAt: 't' }], redo: [{ label: 'Text', doc: 'y' }] },
      'present',
    );
    expect(legacy.past[0]?.label).toBe('Edit');
    expect(legacy.future[0]?.state).toBe('y');
    expect(deserializeHistory<string>('junk', 'fallback').present).toBe('fallback');
  });
});
