import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { checkDatabase } from '../db';
import { auth } from './auth';
import { appRouter } from './trpc';

const port = Number(process.env.API_PORT ?? 3001);

interface TerminalSession {
  terminal?: InstanceType<typeof Bun.Terminal>;
  proc?: ReturnType<typeof Bun.spawn>;
}

const server = Bun.serve<TerminalSession>({
  hostname: '127.0.0.1',
  port,
  async fetch(request, bunServer) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/auth')) {
      return auth.handler(request);
    }

    if (url.pathname === '/api/terminal') {
      const session = await auth.api.getSession({ headers: request.headers });
      if (!session) {
        return new Response('Sign in required', { status: 401 });
      }
      const upgraded = bunServer.upgrade(request, { data: {} });
      return upgraded ? undefined : new Response('WebSocket upgrade failed', { status: 400 });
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
      const terminal = new Bun.Terminal({
        cols: 100,
        rows: 30,
        name: 'xterm-256color',
        data(_term, data) {
          ws.send(data);
        },
      });
      const proc = Bun.spawn([process.env.SHELL ?? 'bash', '-i'], {
        cwd: process.cwd(),
        env: { ...process.env, TERM: 'xterm-256color' },
        terminal,
      });
      ws.data.terminal = terminal;
      ws.data.proc = proc;
    },
    message(ws, message) {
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
      ws.data.proc?.kill();
      ws.data.terminal?.close();
    },
  },
});

console.log(`Dockflow API (tRPC + terminal WS) listening on http://127.0.0.1:${server.port}`);
