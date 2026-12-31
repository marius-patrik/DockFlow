/**
 * Image slice 37 (§52): server history/undo/snapshots engine — live
 * document history report, synthetic state-timeline preview,
 * deterministic verification probes per catalogue case.
 * Pure rules live in plugins/image/functions/image-history.ts.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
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
  HISTORY_CASES,
  historyBrushSource,
  historyStateList,
  jumpHistory,
  newDocumentFromSnapshot,
  normaliseLegacyHistory,
  purgeHistory,
  redoEdit,
  renameSnapshot,
  restoreSnapshot,
  serializeHistory,
  setBrushSourceSnapshot,
  snapshotTrigger,
  stepHistory,
  toggleUndoRedo,
  undoEdit,
} from '@dockflow/plugin-image/functions/image-history';
import sharp from 'sharp';
import type { ImageDocument } from './image-core';

export function historyReport(doc: ImageDocument) {
  const options = clampHistoryOptions(doc.historyOptions ?? {});
  const snapshots = doc.snapshots ?? [];
  const byKind: Record<string, number> = {};
  for (const snapshot of snapshots) byKind[snapshot.kind] = (byKind[snapshot.kind] ?? 0) + 1;
  const editLog = doc.editLog ?? [];
  const layerBytes = doc.layers.reduce(
    (sum, layer) => sum + Math.floor(((layer.pngBase64?.length ?? 0) * 3) / 4),
    0,
  );
  const estimatedStateBytes = layerBytes + doc.width * doc.height * 4;
  return {
    width: doc.width,
    height: doc.height,
    layers: doc.layers.length,
    options,
    snapshots: snapshots.length,
    snapshotKinds: byKind,
    editLogEntries: editLog.length,
    lastEdit: editLog[editLog.length - 1]?.action ?? null,
    estimatedStateBytes,
    cappedHistoryBytes: estimatedStateBytes * options.states,
  };
}

/**
 * Server-rendered synthetic timeline: five edits, a signed jump,
 * then a branch edit — linear history clears the redo branch,
 * non-linear keeps it. Columns are states, present highlighted.
 */
export async function historyPreview(
  doc: ImageDocument,
  input: { steps: number; nonLinear: boolean },
) {
  let machine = createHistoryMachine(30, 'Open', {
    nonLinear: input.nonLinear,
    autoFirstSnapshot: false,
  });
  const edits: [string, number][] = [
    ['Brush', 70],
    ['Levels', 110],
    ['Crop', 150],
    ['Filter', 190],
    ['Text', 225],
  ];
  for (const [label, value] of edits) machine = applyEdit(machine, label, value);
  const jumped = jumpHistory(machine, input.steps);
  machine = applyEdit(jumped.machine, 'Branch edit', 95);
  const rows = historyStateList(machine);
  const values = [
    ...machine.past.map((entry) => entry.state),
    machine.present,
    ...[...machine.future].reverse().map((entry) => entry.state),
  ];
  const width = 256;
  const height = Math.max(
    64,
    Math.min(256, Math.round((256 * doc.height) / Math.max(1, doc.width))),
  );
  const data = Buffer.alloc(width * height * 4, 255);
  const columnWidth = width / Math.max(1, rows.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const column = Math.min(rows.length - 1, Math.floor(x / columnWidth));
      const value = values[column] ?? 0;
      const current = rows[column]?.current ?? false;
      const marker = current && y < 10;
      const index = (y * width + x) * 4;
      data[index] = marker ? 255 : value;
      data[index + 1] = marker ? 80 : Math.round(value * 0.8);
      data[index + 2] = marker ? 40 : Math.round(255 - value * 0.6);
      data[index + 3] = 255;
    }
  }
  const png = await sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
  return {
    steps: input.steps,
    moved: jumped.moved,
    nonLinear: input.nonLinear,
    pastStates: machine.past.length,
    futureStates: machine.future.length,
    presentLabel: machine.presentLabel,
    presentValue: machine.present,
    stateLabels: rows.map((row) => row.label),
    currentIndex: currentStateIndex(machine),
    width,
    height,
    previewPngBase64: png.toString('base64'),
  };
}

interface ProbeResult {
  id: string;
  pass: boolean;
  evidence: string;
}
const result = (id: string, pass: boolean, evidence: string): ProbeResult => ({
  id,
  pass,
  evidence,
});

const seeded = (options = {}) => {
  let machine = createHistoryMachine('open', 'Open', {
    autoFirstSnapshot: false,
    ...options,
  });
  machine = applyEdit(machine, 'Brush', 'brushed');
  machine = applyEdit(machine, 'Levels', 'levelled');
  machine = applyEdit(machine, 'Crop', 'cropped');
  return machine;
};

export function historyProbe(id: string): ProbeResult {
  switch (id) {
    case 'state-list-jump': {
      const machine = seeded();
      const rows = historyStateList(machine);
      const jumped = jumpHistory(machine, -2);
      const clamped = jumpHistory(machine, -99);
      return result(
        id,
        rows.map((row) => row.label).join(',') === 'Open,Brush,Levels,Crop' &&
          rows[currentStateIndex(machine)]?.current === true &&
          jumped.moved === -2 &&
          jumped.machine.present === 'brushed' &&
          clamped.moved === -3 &&
          clamped.machine.present === 'open',
        `states ${rows.map((row) => row.label).join(' → ')}, current index ${currentStateIndex(machine)}, jump −2 → ${jumped.machine.present}, jump −99 clamps at ${clamped.moved} → ${clamped.machine.present}`,
      );
    }
    case 'undo-redo-step': {
      const machine = seeded();
      const toggledOff = toggleUndoRedo(machine);
      const toggledOn = toggleUndoRedo(toggledOff);
      const stepped = stepHistory(machine, -2);
      const pastBeginning = undoEdit(createHistoryMachine('open'));
      const emptyRedo = redoEdit(machine);
      return result(
        id,
        toggledOff.present === 'levelled' &&
          toggledOn.present === 'cropped' &&
          stepped.present === 'brushed' &&
          pastBeginning.present === 'open' &&
          emptyRedo.present === 'cropped',
        `Ctrl+Z toggle ${machine.present} → ${toggledOff.present} → ${toggledOn.present}, step back ×2 → ${stepped.present}, undo past beginning / empty redo are no-ops`,
      );
    }
    case 'states-cap-eviction': {
      let machine = createHistoryMachine(0, 'Open', {
        states: 3,
        autoFirstSnapshot: false,
      });
      for (let value = 1; value <= 6; value++) machine = applyEdit(machine, `Edit ${value}`, value);
      const clamped = clampHistoryOptions({ states: 1000 });
      return result(
        id,
        machine.past.length === 3 &&
          machine.past[0]?.state === 3 &&
          jumpHistory(machine, -99).machine.present === 3 &&
          clamped.states === 200,
        `cap 3 keeps newest states (oldest retained value ${machine.past[0]?.state}), preference 1000 clamps to ${clamped.states} full-record states (partial vs Photoshop 1000)`,
      );
    }
    case 'non-linear-branch': {
      const linear = applyEdit(undoEdit(seeded()), 'Branch', 'branched');
      const nonLinear = applyEdit(undoEdit(seeded({ nonLinear: true })), 'Branch', 'branched');
      return result(
        id,
        linear.future.length === 0 &&
          nonLinear.future.length === 1 &&
          redoEdit(nonLinear).present === 'cropped',
        `linear branch clears redo (${linear.future.length} future), non-linear keeps ${nonLinear.future.length} and redo still reaches ${redoEdit(nonLinear).present}`,
      );
    }
    case 'visibility-undoable': {
      const undoable = applyEdit(seeded(), 'Hide layer', 'hidden', { kind: 'visibility' });
      const notUndoable = applyEdit(seeded({ visibilityUndoable: false }), 'Hide layer', 'hidden', {
        kind: 'visibility',
      });
      return result(
        id,
        undoable.past.length === 4 &&
          undoEdit(undoable).present === 'cropped' &&
          notUndoable.past.length === 3 &&
          notUndoable.present === 'hidden' &&
          undoEdit(notUndoable).present === 'levelled',
        `visibility undoable on records a state (${undoable.past.length} past, undo → ${undoEdit(undoable).present}), off applies without a state (${notUndoable.past.length} past)`,
      );
    }
    case 'snapshot-kinds': {
      let machine = seeded();
      machine = captureSnapshot(machine, { id: 'a', name: 'Full', kind: 'full', layerCount: 3 });
      machine = captureSnapshot(machine, {
        id: 'b',
        name: 'Merged',
        kind: 'merged',
        layerCount: 1,
        state: 'merged-state',
      });
      machine = captureSnapshot(machine, {
        id: 'c',
        name: 'Layer',
        kind: 'layer',
        layerCount: 1,
        state: 'layer-state',
      });
      machine = renameSnapshot(machine, 'b', 'Merged v2');
      machine = setBrushSourceSnapshot(machine, 'c');
      const restored = restoreSnapshot(machine, 'b');
      const deleted = deleteSnapshot(machine, 'a');
      let capped = machine;
      for (let index = 0; index < 60; index++)
        capped = captureSnapshot(capped, { id: `s${index}`, name: `S${index}` });
      return result(
        id,
        machine.snapshots.map((entry) => entry.kind).join(',') === 'full,merged,layer' &&
          machine.snapshots[1]?.name === 'Merged v2' &&
          machine.snapshots[2]?.sourceForBrush === true &&
          restored.present === 'merged-state' &&
          deleted.snapshots.length === 2 &&
          capped.snapshots.length === 50,
        `kinds ${machine.snapshots.map((entry) => entry.kind).join('/')}, rename → ${machine.snapshots[1]?.name}, brush source flagged, restore → ${restored.present}, delete and 50-cap hold`,
      );
    }
    case 'auto-snapshot-save': {
      let machine = createHistoryMachine('open', 'Open', { snapshotOnSave: true });
      const firstTrigger = snapshotTrigger(machine, 'first-edit');
      machine = applyEdit(machine, 'Brush', 'brushed');
      machine = applyEdit(machine, 'Levels', 'levelled');
      const saveTrigger = snapshotTrigger(machine, 'save');
      const noSave = snapshotTrigger(seeded(), 'save');
      return result(
        id,
        firstTrigger &&
          machine.snapshots.length === 1 &&
          machine.snapshots[0]?.name === 'Opening state' &&
          machine.snapshots[0]?.state === 'open' &&
          saveTrigger &&
          !noSave,
        `first edit auto-creates one Opening state snapshot of ${machine.snapshots[0]?.state} (not per edit), snapshot-on-save follows its option (${saveTrigger}/${noSave})`,
      );
    }
    case 'new-doc-duplicate': {
      const machine = captureSnapshot(seeded(), { id: 'a', name: 'Before crop' });
      const fromSnapshot = newDocumentFromSnapshot(machine, 'a', 'doc-2');
      const duplicated = duplicateState(machine, 'doc-3');
      let missingThrew = false;
      try {
        newDocumentFromSnapshot(machine, 'missing', 'doc-4');
      } catch (error) {
        ignoreCaughtError(
          'history probe in image history verify',
          error,
          'refusal is the asserted probe outcome',
        );
        missingThrew = true;
      }
      return result(
        id,
        fromSnapshot.id === 'doc-2' &&
          fromSnapshot.state === 'cropped' &&
          fromSnapshot.snapshots.length === 0 &&
          fromSnapshot.editLog[0]?.action === 'Created from snapshot Before crop' &&
          duplicated.state === 'cropped' &&
          missingThrew,
        `new document ${fromSnapshot.id} from snapshot (${fromSnapshot.name}, empty snapshots, seeded log), duplicate state → ${duplicated.name}, missing snapshot refused`,
      );
    }
    case 'history-art-brush': {
      const withSnapshot = setBrushSourceSnapshot(
        captureSnapshot(seeded(), { id: 'a', name: 'Source', state: 'source-state' }),
        'a',
      );
      const fromSnapshot = historyBrushSource(withSnapshot);
      const fromState = historyBrushSource(seeded());
      const purged = historyBrushSource(purgeHistory(seeded(), 100).machine);
      const blended = blendHistoryBrush({ r: 0, g: 0, b: 0 }, { r: 200, g: 100, b: 50 }, 0.5, 0.5);
      const plan = artHistoryPlan({ style: 'tight', area: 400, tolerance: 25, brushSize: 40 });
      return result(
        id,
        fromSnapshot.kind === 'snapshot' &&
          fromState.kind === 'state' &&
          purged.kind === 'none' &&
          blended.r === 50 &&
          plan.dabRadius === 10 &&
          plan.paintFraction === 0.75 &&
          plan.dabCount > 0,
        `source snapshot → state fallback → purged refusal, opacity×flow blend r ${blended.r}, art-history tight dab radius ${plan.dabRadius} ×${plan.dabCount} paint fraction ${plan.paintFraction}`,
      );
    }
    case 'purge-memory': {
      const machine = captureSnapshot(undoEdit(seeded()), { id: 'a', name: 'Keep' });
      const purged = purgeHistory(machine, 1000);
      return result(
        id,
        purged.machine.past.length === 0 &&
          purged.machine.future.length === 0 &&
          purged.machine.present === 'levelled' &&
          purged.keptSnapshots === 1 &&
          purged.reclaimedBytes === 3000,
        `purge clears ${machine.past.length} past + ${machine.future.length} future, keeps present ${purged.machine.present} and ${purged.keptSnapshots} snapshot, estimated reclaim ${purged.reclaimedBytes} bytes`,
      );
    }
    case 'edit-log': {
      let log = appendEditLog([], 'Brush', '2026-12-28T00:00:00.000Z');
      log = appendEditLog(log, 'Levels', '2026-12-28T00:01:00.000Z');
      let capped = log;
      for (let index = 0; index < 600; index++) capped = appendEditLog(capped, `Edit ${index}`);
      const session = formatEditLog(log, 'session', 'metadata');
      const detailed = formatEditLog(log, 'detailed', 'file');
      return result(
        id,
        capped.length === 500 &&
          session.includes('2 entries') &&
          session.includes('first:') &&
          detailed.includes('Brush') &&
          detailed.includes('Levels') &&
          seeded().editLog.length === 3,
        `log caps at ${capped.length}, session format summarises first/last for metadata, detailed lists every action for file, edits append (${seeded().editLog.length} from 3 edits)`,
      );
    }
    case 'persistence-legacy': {
      const machine = captureSnapshot(undoEdit(seeded()), { id: 'a', name: 'Keep' });
      const restored = deserializeHistory<string>(serializeHistory(machine), 'fallback');
      const legacy = normaliseLegacyHistory<string>(
        {
          undo: [{ updatedAt: '2026-12-27T00:00:00.000Z' }, { label: 'Crop', at: 't', doc: 'x' }],
          redo: [{ label: 'Text', at: 't', doc: 'y' }],
        },
        'present',
      );
      const corrupt = deserializeHistory<string>('not json', 'fallback');
      return result(
        id,
        restored.present === 'levelled' &&
          restored.past.length === machine.past.length &&
          restored.future.length === 1 &&
          restored.snapshots.length === 1 &&
          legacy.past[0]?.label === 'Edit' &&
          legacy.past[1]?.label === 'Crop' &&
          legacy.future[0]?.state === 'y' &&
          corrupt.present === 'fallback' &&
          corrupt.past.length === 0,
        `round-trip keeps present/past/future/snapshots, legacy bare entries normalise to Edit labels, corrupt payload falls back to empty history`,
      );
    }
    default:
      throw new Error(`unknown history case: ${id}`);
  }
}

export function verifyHistory() {
  const results = HISTORY_CASES.map((entry) => historyProbe(entry.id));
  return {
    total: results.length,
    passed: results.filter((entry) => entry.pass).length,
    results,
  };
}
