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
import { leaveDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/leave-diagram-cursor-message';
import { parseDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/parse-diagram-cursor-message';
import {
  pruneDiagramCursors,
  upsertDiagramCursor,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/upsert-diagram-cursor';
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
 * track pan/zoom. Settings: `diagram.realtimeCursors` (show),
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
    // Leave goes over both transports: pagehide peers on other devices
    // only hear the relay, same-origin windows only the channel.
    const sendLeave = () => {
      const leave = leaveDiagramCursorMessage({
        peerId: peerIdRef.current,
        name: peerName,
        documentKey,
        updatedAt: Date.now(),
      });
      channel?.postMessage(leave);
      relay.send('leave', leave);
    };
    // Closing the window never runs React cleanup; pagehide is the last
    // chance to drop this peer instead of leaving a ghost cursor behind
    // until the stale prune. The channel stays open so a bfcache
    // restore re-announces on the next pointer move.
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
  }, [documentKey, peerName, show, staleMs]);

  useEffect(() => {
    if (!show || !share) return;
    const onPointerMove = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest?.('[data-diagram-cursor-root]')) return;
      if (frameRef.current !== null) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = null;
        const point = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
        const cursor: DiagramCursor = {
          peerId: peerIdRef.current,
          name: peerName,
          documentKey,
          x: point.x,
          y: point.y,
          updatedAt: Date.now(),
        };
        channelRef.current?.postMessage({ kind: 'cursor', ...cursor });
        relayRef.current?.send('cursor', cursor);
      });
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [documentKey, peerName, reactFlow, share, show]);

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
