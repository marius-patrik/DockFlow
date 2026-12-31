/**
 * Image slice 27 (§42): co-edit presence model, comment filters,
 * version restore plan, screen-reader announcements (EN/CS/SK),
 * keyboard-only task validation, dialog focus order, autosave/export
 * session queues, restart recovery and progressive tile order. Pure.
 */
import type { Rect } from '@dockflow/lib/image/image-detail';

const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

// --- Presence ---------------------------------------------------------

export interface PresencePeer {
  id: string;
  name: string;
  colour: string;
  selection?: Rect;
  lockLayerId?: string;
  lockExpiresAt?: number;
}

export interface PresenceSnapshot {
  peers: PresencePeer[];
  /** layerId → peer name, only unexpired locks. */
  locks: Record<string, string>;
  selections: { peerId: string; name: string; colour: string; rect: Rect }[];
}

export function presenceSnapshot(peers: PresencePeer[], now: number): PresenceSnapshot {
  const locks: Record<string, string> = {};
  const selections: PresenceSnapshot['selections'] = [];
  for (const peer of peers) {
    if (peer.lockLayerId && (peer.lockExpiresAt ?? 0) > now) locks[peer.lockLayerId] = peer.name;
    if (peer.selection)
      selections.push({
        peerId: peer.id,
        name: peer.name,
        colour: peer.colour,
        rect: peer.selection,
      });
  }
  return { peers, locks, selections };
}

export type FollowState =
  { mode: 'off' } | { mode: 'following'; peerId: string } | { mode: 'detached'; peerId: string };

export type FollowEvent =
  | { kind: 'follow'; peerId: string }
  | { kind: 'local-edit' }
  | { kind: 'rejoin' }
  | { kind: 'stop' }
  | { kind: 'peer-left'; peerId: string };

export function followReducer(state: FollowState, event: FollowEvent): FollowState {
  switch (event.kind) {
    case 'follow':
      return { mode: 'following', peerId: event.peerId };
    case 'local-edit':
      return state.mode === 'following' ? { mode: 'detached', peerId: state.peerId } : state;
    case 'rejoin':
      return state.mode === 'detached' ? { mode: 'following', peerId: state.peerId } : state;
    case 'stop':
      return { mode: 'off' };
    case 'peer-left':
      return state.mode !== 'off' && state.peerId === event.peerId ? { mode: 'off' } : state;
  }
}

// --- Comments + versions ----------------------------------------------

export interface CommentPin {
  id: string;
  author: string;
  resolved: boolean;
  mentions: string[];
}

export function filterComments(
  comments: CommentPin[],
  filter: 'all' | 'unresolved' | 'mine' | 'mentions',
  me: string,
): { visible: CommentPin[]; counts: Record<string, number> } {
  const counts = {
    all: comments.length,
    unresolved: comments.filter((c) => !c.resolved).length,
    mine: comments.filter((c) => c.author === me).length,
    mentions: comments.filter((c) => c.mentions.includes(me)).length,
  };
  const visible = comments.filter((comment) => {
    if (filter === 'unresolved') return !comment.resolved;
    if (filter === 'mine') return comment.author === me;
    if (filter === 'mentions') return comment.mentions.includes(me);
    return true;
  });
  return { visible, counts };
}

/** Restore appends a new version; history is never rewritten. */
export function versionRestorePlan(versions: string[], restoreId: string) {
  const index = versions.indexOf(restoreId);
  if (index < 0) return { ok: false as const, reason: 'unknown version' };
  return {
    ok: true as const,
    restoredFrom: restoreId,
    newVersionIndex: versions.length,
    historyPreserved: versions.length,
  };
}

// --- Announcements ------------------------------------------------------

export type AnnouncementKind = 'tool' | 'layer' | 'slider' | 'dialog';

const TEMPLATES: Record<AnnouncementKind, Record<'en' | 'cs' | 'sk', string>> = {
  tool: { en: '{name} tool selected', cs: 'Nástroj {name} vybrán', sk: 'Nástroj {name} vybraný' },
  layer: {
    en: 'Layer {name}, {index} of {total}',
    cs: 'Vrstva {name}, {index} z {total}',
    sk: 'Vrstva {name}, {index} z {total}',
  },
  slider: {
    en: '{name} {value} percent',
    cs: '{name} {value} procent',
    sk: '{name} {value} percent',
  },
  dialog: {
    en: '{name} dialog, {total} controls',
    cs: 'Dialog {name}, {total} prvků',
    sk: 'Dialóg {name}, {total} prvkov',
  },
};

export function announce(
  kind: AnnouncementKind,
  params: Record<string, string | number>,
  locale: 'en' | 'cs' | 'sk' = 'en',
): string {
  return TEMPLATES[kind][locale].replace(/\{(\w+)\}/g, (_, key: string) =>
    String(params[key] ?? ''),
  );
}

// --- Keyboard-only task + focus order -----------------------------------

export interface KeyboardStep {
  id: string;
  label: string;
  keys: string;
  pointerOnly: boolean;
}

export const KEYBOARD_TASK_SCRIPT: KeyboardStep[] = [
  { id: 'open', label: 'Open document', keys: 'Mod+O', pointerOnly: false },
  { id: 'select-tool', label: 'Select move tool', keys: 'V', pointerOnly: false },
  { id: 'select-layer', label: 'Next layer', keys: 'Alt+]', pointerOnly: false },
  { id: 'adjust', label: 'Adjust opacity', keys: '5 (50%)', pointerOnly: false },
  { id: 'undo', label: 'Undo adjustment', keys: 'Mod+Z', pointerOnly: false },
  { id: 'export', label: 'Export as PNG', keys: 'Mod+Shift+S', pointerOnly: false },
];

export function validateKeyboardScript(steps: KeyboardStep[]) {
  const pointerOnly = steps.filter((step) => step.pointerOnly || !step.keys.trim());
  return {
    ok: pointerOnly.length === 0,
    steps: steps.length,
    pointerOnly: pointerOnly.map((s) => s.id),
  };
}

export interface FocusElement {
  id: string;
  disabled?: boolean;
  hidden?: boolean;
}

export function focusOrderPlan(elements: FocusElement[], initialId?: string) {
  const order = elements.filter((el) => !el.disabled && !el.hidden).map((el) => el.id);
  return {
    order,
    initial: initialId && order.includes(initialId) ? initialId : (order[0] ?? null),
    trap: true,
    returnFocus: true,
  };
}

// --- Autosave / export / recovery / tiles --------------------------------

/**
 * Simulate debounced autosave over edit timestamps. A save takes
 * saveDurationMs; edits landing during a save (or inside the debounce
 * window) coalesce into exactly one follow-up save. Painting is never
 * blocked: edits are accepted at their timestamps regardless.
 */
export function planAutosave(
  editTimesMs: number[],
  debounceMs: number,
  saveDurationMs: number,
): { savesAtMs: number[]; coalescedEdits: number } {
  const edits = [...editTimesMs].sort((a, b) => a - b);
  const savesAtMs: number[] = [];
  let pendingSince: number | null = null;
  let busyUntil = -Infinity;
  for (const edit of edits) {
    if (pendingSince === null) pendingSince = edit;
    const due = Math.max(pendingSince + debounceMs, busyUntil);
    if (edit >= due) {
      savesAtMs.push(due);
      busyUntil = due + saveDurationMs;
      pendingSince = edit > due ? edit : null;
    }
  }
  if (pendingSince !== null) savesAtMs.push(Math.max(pendingSince + debounceMs, busyUntil));
  return { savesAtMs, coalescedEdits: Math.max(0, edits.length - savesAtMs.length) };
}

export function exportJobProgress(
  startedAtMs: number,
  durationMs: number,
  nowMs: number,
): { state: 'running' | 'done'; percent: number; toast: string | null } {
  const percent = Math.round(clamp01((nowMs - startedAtMs) / Math.max(1, durationMs)) * 100);
  const done = percent >= 100;
  return { state: done ? 'done' : 'running', percent, toast: done ? 'Export complete' : null };
}

/** Journal replay order + reconnect backoff (capped exponential). */
export function recoveryPlan(journalIds: string[], attempt: number) {
  return {
    replayOrder: [...journalIds],
    backoffMs: Math.min(30_000, 500 * 2 ** Math.max(0, attempt)),
    reconnect: true,
  };
}

/** Centre-out tile order; mip passes coarse → fine. */
export function progressiveTileOrder(cols: number, rows: number, centre: { x: number; y: number }) {
  const tiles = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      tiles.push({ x, y, distance: Math.hypot(x - centre.x, y - centre.y) });
    }
  }
  tiles.sort((a, b) => a.distance - b.distance || a.y - b.y || a.x - b.x);
  return { mipPasses: [4, 2, 1], tiles };
}
