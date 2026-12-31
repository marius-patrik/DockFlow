import type { DiagramCursor } from './diagram-cursor';
import { diagramCursorHeartbeatMs } from './diagram-cursor-heartbeat-ms';
import { leaveDiagramCursorMessage } from './leave-diagram-cursor-message';

export type DiagramCursorFrame = { kind: 'cursor' | 'leave' } & DiagramCursor;

/**
 * Own-cursor presence state machine (PLAN row 25): pointer moves alone
 * let a stationary peer be stale-pruned while its window is still
 * open, so the last announced position is re-sent on a heartbeat
 * until an explicit leave. `leave` is idempotent — pagehide, share
 * toggled off, and unmount can all fire for one departure and peers
 * see exactly one leave frame — and it suppresses the heartbeat, so
 * a bfcache restore never resurrects the cursor on a timer tick:
 * only a real pointer move, or `resume` on pageshow, re-announces.
 */
export interface DiagramCursorPresence {
  /** Announce a pointer position; re-announces after a leave. */
  move(cursor: DiagramCursor): DiagramCursorFrame;
  /**
   * Re-announce the last position with a fresh timestamp when a beat
   * is due at `now` (or immediately with `force`, e.g. the tab
   * becoming visible again after timer throttling). Null before the
   * first move, after a leave, or when no beat is due yet.
   */
  heartbeat(now: number, staleMs: number, force?: boolean): DiagramCursorFrame | null;
  /** One leave frame for the announced peer, then null until re-announced. */
  leave(now: number): DiagramCursorFrame | null;
  /**
   * Re-announce the last position after a leave (bfcache pageshow,
   * sharing re-enabled, effect remount). When `expected` names a
   * document, a last position from another document stays left;
   * `expected.name` refreshes the announced display name.
   */
  resume(now: number, expected?: { documentKey: string; name?: string }): DiagramCursorFrame | null;
}

export function createDiagramCursorPresence(): DiagramCursorPresence {
  let last: DiagramCursor | null = null;
  let lastSentAt = 0;
  let left = false;

  const announce = (now: number): DiagramCursorFrame => {
    const cursor = { ...(last as DiagramCursor), updatedAt: now };
    last = cursor;
    lastSentAt = now;
    left = false;
    return { kind: 'cursor', ...cursor };
  };

  return {
    move(cursor) {
      last = cursor;
      return announce(cursor.updatedAt);
    },
    heartbeat(now, staleMs, force = false) {
      if (!last || left) return null;
      if (!force && now - lastSentAt < diagramCursorHeartbeatMs(staleMs)) return null;
      return announce(now);
    },
    leave(now) {
      if (!last || left) return null;
      left = true;
      return leaveDiagramCursorMessage({
        peerId: last.peerId,
        name: last.name,
        documentKey: last.documentKey,
        updatedAt: now,
      });
    },
    resume(now, expected) {
      if (!last || !left) return null;
      if (expected && last.documentKey !== expected.documentKey) return null;
      if (expected?.name !== undefined) last = { ...last, name: expected.name };
      return announce(now);
    },
  };
}
