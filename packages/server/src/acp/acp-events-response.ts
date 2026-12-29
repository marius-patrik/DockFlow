import { sessions } from './acp-state';
import type { AcpEvent } from './acp-types';
import { subscribeAcpEvents } from './subscribe-acp-events';

/**
 * GET /api/acp/events?sessionId= — SSE stream of AcpEvent JSON.
 * Returns null when the session is unknown or not owned by `userId`
 * (caller turns that into a 404).
 */
export function acpEventsResponse(sessionId: string, userId: string): Response | null {
  const session = sessions.get(sessionId);
  if (!session || session.userId !== userId) return null;

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: AcpEvent) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          unsubscribe?.();
        }
      };
      unsubscribe = subscribeAcpEvents(sessionId, send, userId);
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': heartbeat\n\n'));
        } catch {
          if (heartbeat) clearInterval(heartbeat);
        }
      }, 25_000);
    },
    cancel() {
      unsubscribe?.();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    },
  });
}
