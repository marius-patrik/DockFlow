import type { GuardDecision } from './part-01';

/** Brush clamp: at most 4× the larger canvas side, at least 1px. */
export function guardBrush(size: number, canvas: { width: number; height: number }): GuardDecision {
  const max = Math.max(1, 4 * Math.max(canvas.width, canvas.height));
  if (!Number.isFinite(size) || size < 1)
    return {
      allowed: false,
      message: `Brush size ${size} is not usable; minimum is 1px.`,
      choices: ['Use 1px', 'Cancel'],
      adjusted: 1,
    };
  if (size > max)
    return {
      allowed: false,
      message: `Brush size ${Math.round(size)}px exceeds the ${max}px maximum for a ${canvas.width}×${canvas.height} canvas.`,
      choices: ['Use clamped size', 'Cancel'],
      adjusted: max,
    };
  return { allowed: true, message: `Brush size ${Math.round(size)}px.`, choices: ['Continue'] };
}

/* ---------------- history edges ---------------- */

export function historyEdge(input: {
  action: 'undo' | 'redo' | 'new-edit' | 'history-brush';
  undoDepth: number;
  redoDepth: number;
  purged?: boolean | undefined;
  nonLinear?: boolean | undefined;
  hasSnapshot?: boolean | undefined;
}): GuardDecision {
  switch (input.action) {
    case 'undo':
      return input.undoDepth > 0
        ? { allowed: true, message: `Undo (${input.undoDepth} states back).`, choices: ['Undo'] }
        : {
            allowed: false,
            message: 'Nothing to undo — already at the earliest history state.',
            choices: ['Stay at earliest state'],
          };
    case 'redo':
      return input.redoDepth > 0
        ? { allowed: true, message: `Redo (${input.redoDepth} states forward).`, choices: ['Redo'] }
        : {
            allowed: false,
            message: 'Nothing to redo — the redo branch is empty.',
            choices: ['Stay at current state'],
          };
    case 'new-edit':
      if (input.redoDepth > 0 && !input.nonLinear)
        return {
          allowed: true,
          message: `New edit clears the ${input.redoDepth}-state redo branch (linear history).`,
          choices: ['Continue with new edit', 'Enable non-linear history'],
        };
      return { allowed: true, message: 'New edit recorded.', choices: ['Continue'] };
    case 'history-brush':
      if (input.purged || input.undoDepth === 0)
        return {
          allowed: false,
          message: input.hasSnapshot
            ? 'History was purged, so the history brush has no source state; a snapshot can serve as the source.'
            : 'History was purged and no snapshot exists, so the history brush has no source state.',
          choices: input.hasSnapshot ? ['Use a snapshot source', 'Cancel'] : ['Cancel'],
        };
      return {
        allowed: true,
        message: 'History brush paints from the chosen history state.',
        choices: ['Continue'],
      };
  }
}

/* ---------------- resource plans ---------------- */

export function saveFailurePlan(kind: 'disk-full' | 'scratch-full' | 'permission' | 'unknown') {
  const messages = {
    'disk-full':
      'Disk full during save: the document stays in memory and the last good file was not overwritten.',
    'scratch-full': 'Scratch space full: the operation was rolled back and the layer is unchanged.',
    permission: 'Save was refused by file permissions; the document stays in memory.',
    unknown: 'Save failed; the document stays in memory and nothing was overwritten.',
  } as const;
  return {
    kind,
    message: messages[kind],
    documentKeptInMemory: true,
    lastGoodFilePreserved: true,
    choices:
      kind === 'scratch-full'
        ? ['Retry with smaller selection', 'Free space and retry', 'Cancel']
        : ['Save a copy elsewhere', 'Free space and retry', 'Keep editing unsaved'],
  };
}

/** Bounded retry: 3 attempts, 0.5s/1s/2s backoff, then CPU fallback stated. */
export function jobRetryPlan(attempt: number) {
  const maxAttempts = 3;
  if (attempt < maxAttempts)
    return {
      retry: true,
      attempt,
      maxAttempts,
      delayMs: 500 * 2 ** attempt,
      message: `Server job failed; retry ${attempt + 1} of ${maxAttempts} after ${500 * 2 ** attempt}ms.`,
      choices: ['Retry job', 'Run on CPU', 'Cancel'],
    };
  return {
    retry: false,
    attempt,
    maxAttempts,
    delayMs: 0,
    message: `Server job failed ${maxAttempts} times; the document is unchanged. CPU fallback remains available.`,
    choices: ['Run on CPU', 'Cancel'],
  };
}

export interface QueuedOp {
  id: string;
  label: string;
  baseRevision: number;
}

export function offlineQueuePlan(ops: QueuedOp[], currentRevision: number) {
  const replay = ops.filter((op) => op.baseRevision >= currentRevision || currentRevision === 0);
  const conflicts = ops.filter(
    (op) => !(op.baseRevision >= currentRevision || currentRevision === 0),
  );
  return {
    queued: ops.length,
    replayInOrder: replay.map((op) => op.id),
    conflicts: conflicts.map((op) => ({
      id: op.id,
      label: op.label,
      message: `“${op.label}” was queued against revision ${op.baseRevision}, current is ${currentRevision}.`,
    })),
    message: ops.length
      ? `${ops.length} queued op${ops.length === 1 ? '' : 's'}: ${replay.length} replay in order, ${conflicts.length} need conflict resolution. Nothing is dropped silently.`
      : 'No queued ops.',
    choices: ['Reconnect and replay', 'Review queued ops', 'Discard queue'],
  };
}

/* ---------------- conflict resolution ---------------- */

export interface ConflictLayer {
  id: string;
  name: string;
  hash: string;
}

export function conflictPlan(local: ConflictLayer[], remote: ConflictLayer[]) {
  const localById = new Map(local.map((l) => [l.id, l]));
  const remoteById = new Map(remote.map((l) => [l.id, l]));
  const addedLocally = local.filter((l) => !remoteById.has(l.id)).map((l) => l.name);
  const addedRemotely = remote.filter((l) => !localById.has(l.id)).map((l) => l.name);
  const changed = local
    .filter((l) => remoteById.has(l.id) && remoteById.get(l.id)!.hash !== l.hash)
    .map((l) => l.name);
  const identical = local.filter(
    (l) => remoteById.has(l.id) && remoteById.get(l.id)!.hash === l.hash,
  ).length;
  return {
    addedLocally,
    addedRemotely,
    changed,
    identical,
    hasConflict: changed.length > 0 || addedLocally.length > 0 || addedRemotely.length > 0,
    choices: [
      {
        id: 'keep-mine',
        label: 'Keep mine',
        loses: addedRemotely.length
          ? `Remote-only layers (${addedRemotely.join(', ')}) and remote edits to ${changed.join(', ') || 'nothing'} are discarded.`
          : 'Remote edits are discarded.',
      },
      {
        id: 'take-theirs',
        label: 'Take theirs',
        loses: addedLocally.length
          ? `Local-only layers (${addedLocally.join(', ')}) and local edits to ${changed.join(', ') || 'nothing'} are discarded.`
          : 'Local edits are discarded.',
      },
      {
        id: 'keep-both',
        label: 'Keep both as a copy',
        loses: 'Nothing; the remote version opens as a separate document copy.',
      },
      {
        id: 'merge-layers',
        label: 'Merge layer by layer',
        loses:
          changed.length > 0
            ? `Layers changed on both sides (${changed.join(', ')}) need a per-layer pick; added layers from both sides are kept.`
            : 'Nothing; added layers from both sides are kept.',
      },
    ],
  };
}
