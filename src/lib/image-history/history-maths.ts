/**
 * Image slice 37 (§52): pure history/undo/snapshot transition rules
 * over opaque state values. The live server stores full document
 * records per state (slice 9); this machine verifies the rules the
 * panel, probes and unit tests share. Immutable: every transition
 * returns a new machine.
 */
import {
  clampHistoryOptions,
  DEFAULT_HISTORY_OPTIONS,
  type HistoryOptions,
} from '../image-analysis';

export type { HistoryOptions };
export { clampHistoryOptions, DEFAULT_HISTORY_OPTIONS };

export interface HistoryEntry<T> {
  /** Label of the edit this entry undoes/redoes. */
  label: string;
  /** Label of the state before that edit (present label after undo). */
  priorLabel: string;
  state: T;
  at?: string | undefined;
}

export type SnapshotKind = 'full' | 'merged' | 'layer';
export interface SnapshotDescriptor<T> {
  id: string;
  name: string;
  kind: SnapshotKind;
  state: T;
  layerCount: number;
  sourceForBrush: boolean;
}

export interface EditLogEntry {
  at: string;
  action: string;
}

export interface HistoryMachine<T> {
  past: HistoryEntry<T>[];
  present: T;
  presentLabel: string;
  /** Redo stack; last entry is the next redo. */
  future: HistoryEntry<T>[];
  snapshots: SnapshotDescriptor<T>[];
  options: HistoryOptions;
  editLog: EditLogEntry[];
  /** True when the last transition was an undo (toggle target). */
  toggled: boolean;
}

export const MAX_SNAPSHOTS = 50;
export const MAX_EDIT_LOG = 500;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function createHistoryMachine<T>(
  initial: T,
  label = 'Open',
  options: Partial<HistoryOptions> = {},
): HistoryMachine<T> {
  return {
    past: [],
    present: initial,
    presentLabel: label,
    future: [],
    snapshots: [],
    options: clampHistoryOptions(options),
    editLog: [],
    toggled: false,
  };
}

export function appendEditLog(
  log: EditLogEntry[],
  action: string,
  at = new Date(0).toISOString(),
): EditLogEntry[] {
  return [...log, { at, action }].slice(-MAX_EDIT_LOG);
}

export function shouldAutoFirstSnapshot<T>(machine: HistoryMachine<T>): boolean {
  return machine.options.autoFirstSnapshot && !machine.past.length && !machine.snapshots.length;
}

export function snapshotTrigger<T>(
  machine: HistoryMachine<T>,
  event: 'first-edit' | 'save',
): boolean {
  return event === 'save' ? machine.options.snapshotOnSave : shouldAutoFirstSnapshot(machine);
}

export function captureSnapshot<T>(
  machine: HistoryMachine<T>,
  input: {
    id: string;
    name: string;
    kind?: SnapshotKind;
    layerCount?: number;
    state?: T;
    sourceForBrush?: boolean;
  },
): HistoryMachine<T> {
  const snapshot: SnapshotDescriptor<T> = {
    id: input.id,
    name: input.name,
    kind: input.kind ?? 'full',
    state: input.state ?? machine.present,
    layerCount: input.layerCount ?? 1,
    sourceForBrush: input.sourceForBrush ?? false,
  };
  const snapshots = [
    ...(input.sourceForBrush
      ? machine.snapshots.map((entry) => ({ ...entry, sourceForBrush: false }))
      : machine.snapshots),
    snapshot,
  ].slice(-MAX_SNAPSHOTS);
  return { ...machine, snapshots };
}

export function applyEdit<T>(
  machine: HistoryMachine<T>,
  label: string,
  next: T,
  input: { kind?: 'edit' | 'visibility'; at?: string } = {},
): HistoryMachine<T> {
  const at = input.at ?? new Date(0).toISOString();
  const editLog = appendEditLog(machine.editLog, label, at);
  if (input.kind === 'visibility' && !machine.options.visibilityUndoable) {
    return { ...machine, present: next, presentLabel: label, editLog, toggled: false };
  }
  const withOpening = shouldAutoFirstSnapshot(machine)
    ? captureSnapshot(machine, { id: 'opening', name: 'Opening state', kind: 'full' })
    : machine;
  const past = [
    ...withOpening.past,
    { label, priorLabel: machine.presentLabel, state: machine.present, at },
  ].slice(-machine.options.states);
  return {
    ...withOpening,
    past,
    present: next,
    presentLabel: label,
    future: machine.options.nonLinear ? machine.future : [],
    editLog,
    toggled: false,
  };
}

export function undoEdit<T>(machine: HistoryMachine<T>): HistoryMachine<T> {
  const entry = machine.past[machine.past.length - 1];
  if (!entry) return machine;
  return {
    ...machine,
    past: machine.past.slice(0, -1),
    present: entry.state,
    presentLabel: entry.priorLabel,
    future: [
      ...machine.future,
      { label: entry.label, priorLabel: entry.priorLabel, state: machine.present },
    ],
    toggled: true,
  };
}

export function redoEdit<T>(machine: HistoryMachine<T>): HistoryMachine<T> {
  const entry = machine.future[machine.future.length - 1];
  if (!entry) return machine;
  return {
    ...machine,
    past: [
      ...machine.past,
      { label: entry.label, priorLabel: machine.presentLabel, state: machine.present },
    ].slice(-machine.options.states),
    present: entry.state,
    presentLabel: entry.label,
    future: machine.future.slice(0, -1),
    toggled: false,
  };
}

/** Photoshop Undo/Redo (Ctrl+Z): toggles the last edit back/forth. */
export function toggleUndoRedo<T>(machine: HistoryMachine<T>): HistoryMachine<T> {
  return machine.toggled && machine.future.length ? redoEdit(machine) : undoEdit(machine);
}

/** Step backward/forward (Ctrl+Alt+Z / Ctrl+Shift+Alt+Z): walks. */
export function stepHistory<T>(machine: HistoryMachine<T>, steps: number): HistoryMachine<T> {
  return jumpHistory(machine, steps).machine;
}

export function jumpHistory<T>(
  machine: HistoryMachine<T>,
  steps: number,
): { machine: HistoryMachine<T>; moved: number } {
  let current = machine;
  let moved = 0;
  const wanted = Math.trunc(steps);
  while (moved > wanted && current.past.length) {
    current = undoEdit(current);
    moved--;
  }
  while (moved < wanted && current.future.length) {
    current = redoEdit(current);
    moved++;
  }
  return { machine: { ...current, toggled: false }, moved };
}

export interface HistoryStateRow {
  label: string;
  current: boolean;
  side: 'past' | 'present' | 'future';
}

export function historyStateList<T>(machine: HistoryMachine<T>): HistoryStateRow[] {
  return [
    ...machine.past.map((entry) => ({
      label: entry.priorLabel,
      current: false,
      side: 'past' as const,
    })),
    { label: machine.presentLabel, current: true, side: 'present' as const },
    ...[...machine.future]
      .reverse()
      .map((entry) => ({ label: entry.label, current: false, side: 'future' as const })),
  ];
}

export const currentStateIndex = <T>(machine: HistoryMachine<T>): number => machine.past.length;

export function renameSnapshot<T>(
  machine: HistoryMachine<T>,
  id: string,
  name: string,
): HistoryMachine<T> {
  if (!name.trim()) throw new Error('snapshot name must not be empty');
  return {
    ...machine,
    snapshots: machine.snapshots.map((entry) =>
      entry.id === id ? { ...entry, name: name.trim() } : entry,
    ),
  };
}

export function deleteSnapshot<T>(machine: HistoryMachine<T>, id: string): HistoryMachine<T> {
  return { ...machine, snapshots: machine.snapshots.filter((entry) => entry.id !== id) };
}

export function setBrushSourceSnapshot<T>(
  machine: HistoryMachine<T>,
  id: string,
): HistoryMachine<T> {
  return {
    ...machine,
    snapshots: machine.snapshots.map((entry) => ({
      ...entry,
      sourceForBrush: entry.id === id,
    })),
  };
}

export function restoreSnapshot<T>(machine: HistoryMachine<T>, id: string): HistoryMachine<T> {
  const snapshot = machine.snapshots.find((entry) => entry.id === id);
  if (!snapshot) throw new Error(`snapshot not found: ${id}`);
  return applyEdit(machine, `Restore snapshot ${snapshot.name}`, snapshot.state);
}

export interface NewDocumentDescriptor<T> {
  id: string;
  name: string;
  state: T;
  snapshots: SnapshotDescriptor<T>[];
  editLog: EditLogEntry[];
  sourceSnapshotId?: string | undefined;
}

export function newDocumentFromSnapshot<T>(
  machine: HistoryMachine<T>,
  snapshotId: string,
  newId: string,
  name?: string,
): NewDocumentDescriptor<T> {
  const snapshot = machine.snapshots.find((entry) => entry.id === snapshotId);
  if (!snapshot) throw new Error(`snapshot not found: ${snapshotId}`);
  return {
    id: newId,
    name: name ?? `Document (${snapshot.name})`,
    state: snapshot.state,
    snapshots: [],
    editLog: [{ at: new Date(0).toISOString(), action: `Created from snapshot ${snapshot.name}` }],
    sourceSnapshotId: snapshot.id,
  };
}

export function duplicateState<T>(
  machine: HistoryMachine<T>,
  newId: string,
  name?: string,
): NewDocumentDescriptor<T> {
  return {
    id: newId,
    name: name ?? `Document (${machine.presentLabel})`,
    state: machine.present,
    snapshots: [],
    editLog: [
      { at: new Date(0).toISOString(), action: `Duplicated state ${machine.presentLabel}` },
    ],
  };
}

export type BrushSource<T> =
  | { kind: 'snapshot'; snapshotId: string; state: T }
  | { kind: 'state'; label: string; state: T }
  | { kind: 'none'; reason: string };

export function historyBrushSource<T>(
  machine: HistoryMachine<T>,
  snapshotId?: string,
): BrushSource<T> {
  const snapshot =
    (snapshotId ? machine.snapshots.find((entry) => entry.id === snapshotId) : undefined) ??
    machine.snapshots.find((entry) => entry.sourceForBrush) ??
    machine.snapshots[0];
  if (snapshot) return { kind: 'snapshot', snapshotId: snapshot.id, state: snapshot.state };
  const opening = machine.past[0];
  if (opening) return { kind: 'state', label: opening.priorLabel, state: opening.state };
  return {
    kind: 'none',
    reason: 'history was purged and no snapshot exists, so the history brush has no source',
  };
}

export interface HistoryRgb {
  r: number;
  g: number;
  b: number;
}

/** History-brush dab: source colour blended by opacity × flow. */
export function blendHistoryBrush(
  current: HistoryRgb,
  source: HistoryRgb,
  opacity: number,
  flow: number,
): HistoryRgb {
  const factor = clamp01(opacity) * clamp01(flow);
  const mix = (a: number, b: number) => a + (b - a) * factor;
  return { r: mix(current.r, source.r), g: mix(current.g, source.g), b: mix(current.b, source.b) };
}

export type ArtHistoryStyle = 'tight' | 'medium' | 'loose' | 'long' | 'curl' | 'dab';
const ART_STYLE: Record<ArtHistoryStyle, { radiusFactor: number; spacingFactor: number }> = {
  tight: { radiusFactor: 0.25, spacingFactor: 0.5 },
  medium: { radiusFactor: 0.5, spacingFactor: 0.75 },
  loose: { radiusFactor: 0.75, spacingFactor: 1 },
  long: { radiusFactor: 0.5, spacingFactor: 1.5 },
  curl: { radiusFactor: 0.6, spacingFactor: 0.6 },
  dab: { radiusFactor: 1, spacingFactor: 1.25 },
};

export function artHistoryPlan(input: {
  style: ArtHistoryStyle;
  area: number;
  tolerance: number;
  brushSize?: number;
}) {
  const style = ART_STYLE[input.style];
  const brushSize = Math.max(1, input.brushSize ?? 40);
  const dabRadius = brushSize * style.radiusFactor;
  const spacing = Math.max(1, dabRadius * 2 * style.spacingFactor);
  const area = Math.max(0, input.area);
  const tolerance = Math.min(100, Math.max(0, input.tolerance));
  return {
    style: input.style,
    dabRadius,
    spacing,
    dabCount: area === 0 ? 0 : Math.max(1, Math.ceil(area / spacing)),
    /** Higher tolerance paints only where source differs strongly. */
    paintFraction: clamp01(1 - tolerance / 100),
  };
}

export function estimateHistoryBytes<T>(machine: HistoryMachine<T>, bytesPerState: number) {
  const states = machine.past.length + machine.future.length;
  return {
    states,
    bytes: states * Math.max(0, bytesPerState),
    cappedBytes: machine.options.states * Math.max(0, bytesPerState),
  };
}

export function purgeHistory<T>(
  machine: HistoryMachine<T>,
  bytesPerState: number,
): { machine: HistoryMachine<T>; reclaimedBytes: number; keptSnapshots: number } {
  const reclaimedBytes = estimateHistoryBytes(machine, bytesPerState).bytes;
  return {
    machine: { ...machine, past: [], future: [], toggled: false },
    reclaimedBytes,
    keptSnapshots: machine.snapshots.length,
  };
}

export function formatEditLog(
  log: EditLogEntry[],
  mode: 'session' | 'detailed',
  target: 'file' | 'metadata',
): string {
  const header = `Edit log (${mode}, ${target}): ${log.length} entries`;
  if (!log.length) return header;
  if (mode === 'session') {
    const first = log[0] as EditLogEntry;
    const last = log[log.length - 1] as EditLogEntry;
    return [header, `first: ${first.at} ${first.action}`, `last: ${last.at} ${last.action}`].join(
      '\n',
    );
  }
  return [header, ...log.map((entry) => `${entry.at} ${entry.action}`)].join('\n');
}

export function serializeHistory<T>(machine: HistoryMachine<T>): string {
  return JSON.stringify({
    past: machine.past,
    present: machine.present,
    presentLabel: machine.presentLabel,
    future: machine.future,
    snapshots: machine.snapshots,
    options: machine.options,
    editLog: machine.editLog,
  });
}

export function deserializeHistory<T>(raw: string, fallback: T): HistoryMachine<T> {
  try {
    const parsed = JSON.parse(raw) as Partial<HistoryMachine<T>>;
    if (!Array.isArray(parsed.past) || !Array.isArray(parsed.future) || !('present' in parsed))
      return createHistoryMachine(fallback);
    return {
      past: parsed.past,
      present: parsed.present as T,
      presentLabel: parsed.presentLabel ?? 'Open',
      future: parsed.future,
      snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots.slice(-MAX_SNAPSHOTS) : [],
      options: clampHistoryOptions(parsed.options ?? {}),
      editLog: Array.isArray(parsed.editLog) ? parsed.editLog.slice(-MAX_EDIT_LOG) : [],
      toggled: false,
    };
  } catch {
    return createHistoryMachine(fallback);
  }
}

/**
 * Normalise the live history-file shape: labelled entries, or
 * pre-slice-9 bare documents (label 'Edit', time from updatedAt).
 */
export function normaliseLegacyHistory<T>(
  raw: { undo?: unknown[]; redo?: unknown[] },
  present: T,
  presentLabel = 'Open',
): HistoryMachine<T> {
  const entryOf = (value: unknown, priorLabel: string): HistoryEntry<T> => {
    if (value && typeof value === 'object' && 'doc' in value) {
      const labelled = value as { label?: string; at?: string; doc: T };
      return {
        label: labelled.label ?? 'Edit',
        priorLabel,
        state: labelled.doc,
        at: labelled.at,
      };
    }
    const bare = value as { updatedAt?: string };
    return { label: 'Edit', priorLabel, state: value as T, at: bare?.updatedAt };
  };
  const past: HistoryEntry<T>[] = [];
  let prior = 'Open';
  for (const value of raw.undo ?? []) {
    const entry = entryOf(value, prior);
    past.push(entry);
    prior = entry.label;
  }
  const future = (raw.redo ?? []).map((value) => entryOf(value, presentLabel));
  return { ...createHistoryMachine(present, presentLabel), past, future };
}
