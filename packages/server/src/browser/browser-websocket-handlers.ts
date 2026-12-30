import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { isBlockedHostname } from '@dockflow/plugin-browser/functions/browser-blocklist';
import { assertUpstreamAllowed } from './assert-upstream-allowed';
import type { BrowserSocketData } from './browser-socket-data';
import { wisp } from './wisp-server';

interface BrowserSocketState {
  wispShim?: WispSocketShim;
  upstream?: WebSocket;
  upstreamReady?: boolean;
  queue?: (string | ArrayBuffer)[];
  handshakeDone?: boolean;
}
const socketStates = new WeakMap<object, BrowserSocketState>();

/** Control frames to the client shim are NUL-prefixed JSON. */
// NUL-prefixed control frames cannot collide with page data.
const WS_CONTROL_PREFIX = '\u0000dockflow:';

type BunSocket = Bun.ServerWebSocket<BrowserSocketData>;

/** DOM-WebSocket-shaped shim so wisp-js ServerConnection runs on Bun WS. */
class WispSocketShim {
  binaryType = 'arraybuffer';
  readyState = 1;
  OPEN = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: ArrayBuffer }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(private socket: BunSocket) {}
  get bufferedAmount(): number {
    return typeof this.socket.getBufferedAmount === 'function'
      ? this.socket.getBufferedAmount()
      : 0;
  }
  send(data: ArrayBuffer | Uint8Array): void {
    this.socket.send(data as ArrayBuffer);
  }
  close(code?: number, reason?: string): void {
    this.readyState = 3;
    this.socket.close(code, reason);
  }
  deliver(message: string | Buffer): void {
    const data =
      typeof message === 'string'
        ? new TextEncoder().encode(message).buffer
        : (message.buffer.slice(
            message.byteOffset,
            message.byteOffset + message.byteLength,
          ) as ArrayBuffer);
    this.onmessage?.({ data });
  }
}

// NUL-prefixed control frames cannot collide with page data.

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

export const browserWebSocketHandlers = {
  open(ws: BunSocket): void {
    const state: BrowserSocketState = { queue: [] };
    socketStates.set(ws, state);
    if (ws.data.kind === 'browser-wisp') {
      // wisp-js global options stay strict (see module top); ws.data
      // policy flags apply to the fetch/WS transport, not wisp.
      const shim = new WispSocketShim(ws);
      state.wispShim = shim;
      const connection = new wisp.ServerConnection(shim, '/api/browser/wisp/', {
        wisp_version: 2,
      });
      fireAndForget(
        'open in browser websocket handlers',
        (async () => {
          try {
            await connection.setup();
            await connection.run();
          } catch {
            ws.close();
          }
        })(),
      );
    }
    // browser-ws: wait for the handshake frame {target,protocols,headers}.
  },

  message(ws: BunSocket, message: string | Buffer): void {
    const state = socketStates.get(ws);
    if (!state) return;
    if (ws.data.kind === 'browser-wisp') {
      state.wispShim?.deliver(message);
      return;
    }
    if (!state.handshakeDone) {
      state.handshakeDone = true;
      fireAndForget(
        'open upstream web socket in browser websocket handlers',
        openUpstreamWebSocket(ws, state, message),
      );
      return;
    }
    if (state.upstreamReady && state.upstream) {
      state.upstream.send(message as string);
    } else {
      state.queue?.push(
        typeof message === 'string'
          ? message
          : (message.buffer.slice(
              message.byteOffset,
              message.byteOffset + message.byteLength,
            ) as ArrayBuffer),
      );
    }
  },

  close(ws: BunSocket): void {
    const state = socketStates.get(ws);
    if (state?.wispShim) {
      state.wispShim.readyState = 3;
      state.wispShim.onclose?.();
    }
    state?.upstream?.close();
    socketStates.delete(ws);
  },
};

async function openUpstreamWebSocket(
  ws: BunSocket,
  state: BrowserSocketState,
  handshake: string | Buffer,
): Promise<void> {
  try {
    const text = typeof handshake === 'string' ? handshake : handshake.toString('utf8');
    const parsed = JSON.parse(text) as {
      target: string;
      protocols?: string[];
      headers?: [string, string][] | undefined;
    };
    const target = new URL(parsed.target);
    if (target.protocol !== 'ws:' && target.protocol !== 'wss:') {
      throw new Error(`Blocked scheme ${target.protocol}`);
    }
    const httpUrl = new URL(target.href);
    httpUrl.protocol = target.protocol === 'wss:' ? 'https:' : 'http:';
    await assertUpstreamAllowed(httpUrl, { allowLocalNetwork: ws.data.allowLocalNetwork });
    if (ws.data.adBlock && isBlockedHostname(target.hostname)) {
      throw new Error('Blocked by Dockflow ad/tracker blocklist');
    }
    const headers: Record<string, string> = {};
    for (const [key, value] of parsed.headers ?? []) {
      if (!HOP_BY_HOP.has(key.toLowerCase())) headers[key] = value;
    }
    // Bun's WebSocket client accepts headers/protocols via options object.
    const upstream = new WebSocket(target.href, {
      headers,
      protocols: parsed.protocols?.length ? parsed.protocols : undefined,
    } as unknown as string[]);
    upstream.binaryType = 'arraybuffer';
    state.upstream = upstream;
    upstream.onopen = () => {
      state.upstreamReady = true;
      ws.send(
        `${WS_CONTROL_PREFIX}${JSON.stringify({ type: 'open', protocol: upstream.protocol ?? '' })}`,
      );
      for (const queued of state.queue ?? []) upstream.send(queued as string);
      state.queue = [];
    };
    upstream.onmessage = (event) => {
      ws.send(event.data as string);
    };
    upstream.onclose = (event) => {
      ws.send(
        `${WS_CONTROL_PREFIX}${JSON.stringify({ type: 'close', code: event.code, reason: event.reason })}`,
      );
      ws.close();
    };
    upstream.onerror = () => {
      ws.send(`${WS_CONTROL_PREFIX}${JSON.stringify({ type: 'error', error: 'upstream error' })}`);
    };
  } catch (error) {
    ws.send(
      `${WS_CONTROL_PREFIX}${JSON.stringify({
        type: 'error',
        error: error instanceof Error ? error.message : 'upstream connect failed',
      })}`,
    );
    ws.close();
  }
}
