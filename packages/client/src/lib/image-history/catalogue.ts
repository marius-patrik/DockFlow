/**
 * Image slice 37 (§52): history, undo & snapshots verification
 * catalogue as data. Pure; shared by panel, server probes and tests.
 */

export type HistoryStatus = 'handled' | 'partial';
export interface HistoryCase {
  id: string;
  group: string;
  title: string;
  detail: string;
  status: HistoryStatus;
  procedure: string;
}

const probe = 'image.historyProbe';
export const HISTORY_CASES: HistoryCase[] = [
  {
    id: 'state-list-jump',
    group: 'History panel',
    title: 'State list, current indicator, click-to-revert jump',
    detail:
      'Labelled past/present/future state list with current-state index; jump moves by signed steps and clamps to available depth, reporting how far it actually moved.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'undo-redo-step',
    group: 'Undo',
    title: 'Undo/Redo toggle vs step backward/forward',
    detail:
      'Undo/Redo toggles the last edit back and forth; step backward/forward walks multiple states. Undo past the beginning and redo with an empty future are no-ops.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'states-cap-eviction',
    group: 'Options',
    title: 'History states cap + oldest-first eviction',
    detail:
      'States preference clamps through clampHistoryOptions (1–200 full-record states, oldest evicted first). Photoshop 1–1000 range partial: each state is a full document record.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'non-linear-branch',
    group: 'Options',
    title: 'Non-linear history keeps the redo branch',
    detail:
      'Linear edit after undo clears the redo branch; with allow-non-linear-history on, the branch stays reachable by redo/jump after a new edit.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'visibility-undoable',
    group: 'Options',
    title: 'Make layer visibility changes undoable toggle',
    detail:
      'Visibility edits record a history state only when the option is on; off applies the change without consuming an undo step.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'snapshot-kinds',
    group: 'Snapshots',
    title: 'Snapshots full/merged/layer, rename, delete, restore',
    detail:
      'Capture descriptors for full document, merged composite and current layer; rename/delete/restore, brush-source flag, 50-snapshot cap.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'auto-snapshot-save',
    group: 'Snapshots',
    title: 'Auto-create first snapshot + snapshot on save',
    detail:
      'Opening-state snapshot is created on the first edit when auto-first is on (once only); snapshot-on-save trigger decision follows its option.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'new-doc-duplicate',
    group: 'Snapshots',
    title: 'New document from snapshot/state, duplicate state',
    detail:
      'New-document descriptor carries the snapshot/state contents under a fresh id with empty snapshots and a seeded edit log; duplicate state mirrors the present.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'history-art-brush',
    group: 'Brushes',
    title: 'History + art-history brush source selection',
    detail:
      'Brush source prefers the flagged/chosen snapshot, falls back to the opening state, refuses plainly after purge with no snapshot; opacity/flow blend and art-history style/area/tolerance dab plan.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'purge-memory',
    group: 'History panel',
    title: 'Clear history (purge) + memory reclaim estimate',
    detail:
      'Purge clears past and future, keeps snapshots and the present state, estimates reclaimed bytes from serialised state size. Allocator-level reclaim partial.',
    status: 'partial',
    procedure: probe,
  },
  {
    id: 'edit-log',
    group: 'Edit log',
    title: 'Edit log session/detailed, file/metadata targets',
    detail:
      'Every edit appends to the log (500-entry cap); session format summarises, detailed lists each action with its time, for file or metadata destinations.',
    status: 'handled',
    procedure: probe,
  },
  {
    id: 'persistence-legacy',
    group: 'Persistence',
    title: 'History persistence round-trip + legacy normalisation',
    detail:
      'Serialise/deserialise round-trips stacks, snapshots, options and log; pre-slice-9 bare-document history entries normalise on read and corrupt payloads fall back to empty history. Cross-device history sync not claimed.',
    status: 'partial',
    procedure: 'image.historyPreview',
  },
];

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchHistoryCases(query: string): HistoryCase[] {
  const needle = fold(query.trim());
  if (!needle) return HISTORY_CASES;
  return HISTORY_CASES.filter((entry) =>
    fold(`${entry.id} ${entry.group} ${entry.title} ${entry.detail}`).includes(needle),
  );
}

export function historySummary() {
  return {
    total: HISTORY_CASES.length,
    handled: HISTORY_CASES.filter((entry) => entry.status === 'handled').length,
    partial: HISTORY_CASES.filter((entry) => entry.status === 'partial').length,
    groups: [...new Set(HISTORY_CASES.map((entry) => entry.group))],
  };
}
