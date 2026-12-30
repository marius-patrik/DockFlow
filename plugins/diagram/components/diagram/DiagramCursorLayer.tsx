import { useSetting } from '@dockflow/lib/settings';
import {
  connectDiagramCursorRelay,
  type DiagramCursorRelay,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/connect-diagram-cursor-relay';
import {
  DIAGRAM_CURSOR_CHANNEL,
  type DiagramCursor,
  diagramCursorColor,
  diagramCursorInitials,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor';
import { diagramCursorHeartbeatMs } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-heartbeat-ms';
import {
  createDiagramCursorPresence,
  type DiagramCursorFrame,
  type DiagramCursorPresence,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-presence';
import { parseDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/parse-diagram-cursor-message';
import { pruneDiagramCursors } from '@dockflow/plugin-diagram/functions/diagram-cursors/prune-diagram-cursors';
import { upsertDiagramCursor } from '@dockflow/plugin-diagram/functions/diagram-cursors/upsert-diagram-cursor';
import { useReactFlow, ViewportPortal } from '@xyflow/react';
import { useEffect, useRef, useState } from 'react';
import { leaveDiagramCursorMessage } from '../../functions/diagram-cursors/leave-diagram-cursor-message';

interface DiagramCursorLayerProps {
  documentKey: string;
  peerName: string;
}

/**
 * Real-time cursors (PLAN row 56): broadcasts this window's flow-space
 * pointer over BroadcastChannel (same-origin windows) and the server
 * relay (`/api/diagram/cursors/ws`, cross-device) with one message
 * shape, and renders peers editing the same
 * diagram as coloured pointer + name chips in the viewport, so they
 * track pan/zoom. A heartbeat re-announces a stationary cursor so
 * peers only stale-prune a peer that actually went away; pagehide,
 * sharing toggled off, and unmount each send one leave over both
 * transports, and a bfcache pageshow re-announces the last position.
 * Settings: `diagram.realtimeCursors` (show),
 * `diagram.shareCursor` (send), `diagram.cursorLabel`,
 * `diagram.cursorStaleSeconds`.
 */
export function DiagramCursorLayer({ documentKey, peerName }: DiagramCursorLayerProps) {
  const reactFlow = useReactFlow();
  const show = useSetting<boolean>('diagram.realtimeCursors') !== false;
  const share = useSetting<boolean>('diagram.shareCursor') !== false;
  const labelMode = useSetting<string>('diagram.cursorLabel') ?? 'name';
  const staleSeconds = useSetting<number>('diagram.cursorStaleSeconds');
  const staleMs = (typeof staleSeconds === 'number' && staleSeconds > 0 ? staleSeconds : 5) * 1000;
  const [cursors, setCursors] = useState<DiagramCursor[]>([]);
  const peerIdRef = useRef(`peer-${Math.random().toString(36).slice(2, 10)}`);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const relayRef = useRef<DiagramCursorRelay | null>(null);
  const frameRef = useRef<number | null>(null);
  const presenceRef = useRef<DiagramCursorPresence>(createDiagramCursorPresence());

  /** One frame over both transports; same peerId dedupes on receipt. */
  const broadcast = useCallback((frame: DiagramCursorFrame | null) => {
    if (!frame) return;
    channelRef.current?.postMessage(frame);
    relayRef.current?.send(frame.kind, frame);
  }, []);

  /** Idempotent: pagehide + share-off + unmount send one leave total. */
  const sendLeave = useCallback(() => {
    broadcast(presenceRef.current.leave(Date.now()));
  }, [broadcast]);

  useEffect(() => {
    if (!show) return;
    const applyCursor = (kind: 'cursor' | 'leave', cursor: DiagramCursor) => {
      setCursors((previous) =>
        kind === 'leave'
          ? previous.filter((entry) => entry.peerId !== cursor.peerId)
          : upsertDiagramCursor(previous, cursor, {
              selfPeerId: peerIdRef.current,
              documentKey,
              now: Date.now(),
              staleMs,
            }),
      );
    };
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(DIAGRAM_CURSOR_CHANNEL);
      channelRef.current = channel;
      channel.onmessage = (event: MessageEvent) => {
        const cursor = parseDiagramCursorMessage(event.data);
        if (!cursor) return;
        applyCursor(
          (event.data as { kind?: string }).kind === 'leave' ? 'leave' : 'cursor',
          cursor,
        );
      };
    }
    const relay = connectDiagramCursorRelay({ documentKey, onCursor: applyCursor });
    relayRef.current = relay;
    const prune = window.setInterval(
      () => setCursors((previous) => pruneDiagramCursors(previous, Date.now(), staleMs)),
      1000,
    );
    // Closing the window never runs React cleanup; pagehide is the last
    // chance to drop this peer instead of leaving a ghost cursor behind
    // until the stale prune, on the relay as well as the channel. The
    // transports stay open so a bfcache restore can re-announce the
    // last position on pageshow (see the share effect).
    window.addEventListener('pagehide', sendLeave);
    return () => {
      window.removeEventListener('pagehide', sendLeave);
      window.clearInterval(prune);
      sendLeave();
      channel?.close();
      channelRef.current = null;
      relay.close();
      relayRef.current = null;
    };
  }, [documentKey, sendLeave, show, staleMs]);

  // Turning sharing (or the whole layer) off drops this peer at once
  // instead of leaving a ghost until the stale prune.
  useEffect(() => {
    if (!show || !share) sendLeave();
  }, [sendLeave, share, show]);

  useEffect(() => {
    if (!show || !share) return;
    const presence = presenceRef.current;
    // Re-announce after a leave that this same document caused:
    // sharing re-enabled, an effect remount, or (below) pageshow.
    broadcast(presence.resume(Date.now(), { documentKey, name: peerName }));
    const onPointerMove = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest?.('[data-diagram-cursor-root]')) return;
      if (frameRef.current !== null) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        const point = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
        broadcast(
          presence.move({
            peerId: peerIdRef.current,
            name: peerName,
            documentKey,
            x: point.x,
            y: point.y,
            updatedAt: Date.now(),
          }),
        );
      });
    };
    // Stationary peers stay present: re-announce the last position
    // inside the stale window until an explicit leave.
    const heartbeat = window.setInterval(
      () => broadcast(presence.heartbeat(Date.now(), staleMs)),
      diagramCursorHeartbeatMs(staleMs),
    );
    const onPageShow = () =>
      broadcast(presence.resume(Date.now(), { documentKey, name: peerName }));
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        broadcast(presence.heartbeat(Date.now(), staleMs, true));
      }
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(heartbeat);
      // A queued frame must not re-announce after this effect ends.
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [broadcast, documentKey, peerName, reactFlow, share, show, staleMs]);

  if (!show || cursors.length === 0) return null;
  return (
    <ViewportPortal>
      {cursors.map((cursor) => {
        const color = diagramCursorColor(cursor.peerId);
        return (
          <div
            key={cursor.peerId}
            aria-hidden="true"
            data-testid="diagram-peer-cursor"
            className="pointer-events-none absolute z-10"
            style={{ left: cursor.x, top: cursor.y }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M2 1 L16 9 L9 10.5 L6 17 Z" fill={color} stroke="white" strokeWidth="1.2" />
            </svg>
            {labelMode !== 'hidden' ? (
              <span
                className="absolute top-4 left-3 rounded-full px-1.5 py-0.5 text-caption font-medium whitespace-nowrap text-white"
                style={{ backgroundColor: color }}
              >
                {labelMode === 'initials'
                  ? diagramCursorInitials(cursor.name)
                  : cursor.name || 'Editor'}
              </span>
            ) : null}
          </div>
        );
      })}
    </ViewportPortal>
  );
}
