import path from 'node:path';
import watcher from '@parcel/watcher';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { checkDatabase } from '../db';
import { acpEventsResponse } from './acp';
import { auth } from './auth';
import { type BrowserSocketData, browserWebSocketHandlers, handleBrowserRequest } from './browser';
import { handleChatRequest } from './chat';
import { handlePdfRequest } from './pdf';
import { appRouter } from './trpc';

const port = Number(process.env.API_PORT ?? 3001);
const ROOT = process.cwd();
const WATCH_IGNORED = new Set(['node_modules', '.git', '.postgres-data', 'dist', '.venv-litellm']);

type SocketData =
  | {
      kind: 'terminal' | 'watch';
      shell?: string;
      terminal?: InstanceType<typeof Bun.Terminal>;
      proc?: ReturnType<typeof Bun.spawn>;
    }
  | BrowserSocketData;

type Socket = Bun.ServerWebSocket<SocketData>;

const watchSockets = new Set<Socket>();
const pendingPaths = new Set<string>();
let broadcastTimer: ReturnType<typeof setTimeout> | undefined;
let watcherPromise: Promise<watcher.AsyncSubscription> | undefined;

function scheduleBroadcast(): void {
  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = undefined;
    if (pendingPaths.size === 0) return;
    const message = JSON.stringify({ type: 'change', paths: [...pendingPaths].sort() });
    pendingPaths.clear();
    for (const socket of watchSockets) {
      try {
        socket.send(message);
      } catch {
        watchSockets.delete(socket);
      }
    }
  }, 150);
}

/** Start the single shared filesystem watcher on first use; keep it running. */
function ensureWatcher(): void {
  if (watcherPromise) return;
  watcherPromise = watcher.subscribe(
    ROOT,
    (error, events) => {
      if (error) {
        console.error('File watcher error:', error);
        return;
      }
      for (const event of events) {
        const rel = path.relative(ROOT, event.path).split(path.sep).join('/');
        if (!rel || rel.startsWith('../')) continue;
        const segments = rel.split('/');
        if (segments.some((segment) => WATCH_IGNORED.has(segment))) continue;
        const base = segments[segments.length - 1] ?? '';
        if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') continue;
        pendingPaths.add(rel);
      }
      if (pendingPaths.size > 0) scheduleBroadcast();
    },
    {
      ignore: [
        path.join(ROOT, 'node_modules'),
        path.join(ROOT, '.git'),
        path.join(ROOT, '.postgres-data'),
        path.join(ROOT, 'dist'),
        path.join(ROOT, '.venv-litellm'),
      ],
    },
  );
  watcherPromise.catch((error) => {
    console.error('Failed to start file watcher:', error);
    watcherPromise = undefined;
  });
}

const server = Bun.serve<SocketData>({
  hostname: '127.0.0.1',
  port,
  // @ts-expect-error Bun fetch may return undefined after WS upgrade
  async fetch(request, bunServer) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/auth')) {
      return auth.handler(request);
    }

    if (url.pathname === '/api/terminal' || url.pathname === '/api/watch') {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) {
        return new Response('Sign in required', { status: 401 });
      }
      const kind = url.pathname === '/api/watch' ? 'watch' : 'terminal';
      // Optional shell from the terminal.shell setting; allowlisted below.
      const shell = url.searchParams.get('shell') ?? undefined;
      const upgraded = bunServer.upgrade(request, { data: { kind, shell } });
      return upgraded ? undefined : new Response('WebSocket upgrade failed', { status: 400 });
    }

    // Chat (LiteLLM gateway) — AI SDK UI message stream, session required.
    if (url.pathname === '/api/chat' && request.method === 'POST') {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) {
        return Response.json({ error: 'unauthorized' }, { status: 401 });
      }
      return handleChatRequest(request, session.user.id);
    }

    // ACP agent events (SSE), session required; 404 for unknown sessions
    // and sessions owned by another user.
    if (url.pathname === '/api/acp/events' && request.method === 'GET') {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) {
        return Response.json({ error: 'unauthorized' }, { status: 401 });
      }
      const sessionId = url.searchParams.get('sessionId');
      const response = sessionId ? acpEventsResponse(sessionId, session.user.id) : null;
      return response ?? Response.json({ error: 'unknown-session' }, { status: 404 });
    }

    if (url.pathname.startsWith('/api/browser/')) {
      const session = await auth.api.getSession({ headers: request.headers });
      return handleBrowserRequest(request, {
        session,
        upgrade: (data) => bunServer.upgrade(request, { data }),
      });
    }

    if (url.pathname.startsWith('/api/pdf/')) {
      const response = await handlePdfRequest(request);
      if (response) return response;
    }

    if (url.pathname === '/api/health') {
      return Response.json(
        { ok: true, database: await checkDatabase() },
        { headers: { 'access-control-allow-origin': '*' } },
      );
    }

    if (url.pathname.startsWith('/api/trpc')) {
      return fetchRequestHandler({
        endpoint: '/api/trpc',
        req: request,
        router: appRouter,
        createContext: async ({ req }) => ({
          session: await auth.api.getSession({ headers: req.headers }),
          headers: req.headers,
        }),
      });
    }

    return Response.json({ error: 'not found' }, { status: 404 });
  },
  websocket: {
    open(ws) {
      if (ws.data.kind === 'browser-wisp' || ws.data.kind === 'browser-ws') {
        browserWebSocketHandlers.open(ws as never);
        return;
      }
      if (ws.data.kind === 'watch') {
        watchSockets.add(ws);
        ensureWatcher();
        return;
      }
      const terminal = new Bun.Terminal({
        cols: 100,
        rows: 30,
        name: 'xterm-256color',
        data(_term, data) {
          ws.send(data);
        },
      });
      const requested = ws.data.shell;
      const shell =
        requested && /^\/(bin|usr\/bin)\/[a-z0-9_-]+$/.test(requested)
          ? requested
          : (process.env.SHELL ?? 'bash');
      const proc = Bun.spawn([shell, '-i'], {
        cwd: process.cwd(),
        env: { ...process.env, TERM: 'xterm-256color' },
        terminal,
      });
      ws.data.terminal = terminal;
      ws.data.proc = proc;
    },
    message(ws, message) {
      if (ws.data.kind === 'browser-wisp' || ws.data.kind === 'browser-ws') {
        browserWebSocketHandlers.message(ws as never, message);
        return;
      }
      if (ws.data.kind === 'watch') return;
      const terminal = ws.data.terminal;
      if (!terminal) return;
      const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
      try {
        const parsed = JSON.parse(text) as
          | { type: 'input'; data: string }
          | { type: 'resize'; cols: number; rows: number };
        if (parsed.type === 'input') terminal.write(parsed.data);
        else if (parsed.type === 'resize') terminal.resize(parsed.cols, parsed.rows);
      } catch {
        terminal.write(text);
      }
    },
    close(ws) {
      if (ws.data.kind === 'browser-wisp' || ws.data.kind === 'browser-ws') {
        browserWebSocketHandlers.close(ws as never);
        return;
      }
      if (ws.data.kind === 'watch') {
        watchSockets.delete(ws);
        return;
      }
      ws.data.proc?.kill();
      ws.data.terminal?.close();
    },
  },
});

console.log(`Dockflow API (tRPC + terminal/watch WS) listening on http://127.0.0.1:${server.port}`);
