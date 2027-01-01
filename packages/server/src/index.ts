import path from 'node:path';
import type { HostInfo } from '@dockflow/client/lib/host-types';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { DIAGRAM_CURSOR_MAX_DOCUMENT_KEY_CHARS } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor';
import watcher from '@parcel/watcher';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { acpEventsResponse } from './acp';
import { activeRepoRoot } from './active-repo-root';
import { handleAgentRequest } from './agent';
import { type BrowserSocketData, browserWebSocketHandlers, handleBrowserRequest } from './browser';
import { capRequestBody } from './cap-request-body';
import { resolveCollabRoute } from './collab-routing/resolve-collab-route';
import { corsGate } from './cors-gate';
import { assertRlsEnforcement } from './database/assert-rls-enforcement';
import { startExportScheduleRunner } from './database/export-schedules/export-schedule-runner';
import { checkDatabase } from './db/index';
import { runWithRlsContext } from './db/run-with-rls-context';
import { startDbMaintenance } from './db-maintenance';
import {
  type DiagramCursorSocketData,
  diagramCursorHandlers,
  diagramCursorSocketData,
} from './diagram-cursors/relay-hub';
import { collaborationSocketData } from './document-collaboration/collaboration-socket-data';
import {
  type CollaborationSocketData,
  documentCollaborationHandlers,
} from './document-collaboration/room-hub';
import { getAuth } from './get-auth';
import { getServerConfig } from './get-server-config';
import { hasHostAccess } from './has-host-access';
import { diffWatchSnapshots } from './hosts/diff-watch-snapshots';
import { effectiveHost } from './hosts/effective-host';
import { getHostCredential } from './hosts/get-host-credential';
import { materialiseCredential } from './hosts/materialise-credential';
import { ownedHostById } from './hosts/owned-host-by-id';
import type { WatchSnapshot } from './hosts/remote-watch';
import { remoteWatchSnapshot } from './hosts/remote-watch-snapshot';
import { shellQuote } from './hosts/shell-quote';
import { sshArgs } from './hosts/ssh-args';
import { userSshHome } from './hosts/user-ssh-home';
import { idempotencyBatchRefusal } from './idempotency-batch-refusal';
import { builtInJobHandlers } from './jobs/built-in-job-handlers';
import { startJobsWorker } from './jobs/start-jobs-worker';
import { type LspSocketData, lspSocketData, lspWebSocketHandlers } from './lsp/websocket';
import { handleMcpRequest } from './mcp/http';
import { handleMusicArtwork, handleMusicStream } from './music';
import { handleMusicPodcastEpisode } from './music-podcast';
import { handleMusicRadioStream } from './music-radio';
import { handleOauthRequest, oauthMetadata } from './oauth/handle-oauth-request';
import { builtInOutboxConsumers } from './outbox-consumers';
import { parseTerminalArgsParam } from './parse-terminal-args-param';
import { parseTerminalEnvParam } from './parse-terminal-env-param';
import { handlePdfRequest } from './pdf';
import { createRemoteLoginHandler } from './remote-login';
import { resolveRequestId, withRequestIdHeader } from './request-id';
import { resolveHealth } from './resolve-health';
import { resolveTerminalCwd } from './resolve-terminal-cwd';
import { resolveTerminalShell } from './resolve-terminal-shell';
import { serveWebClient } from './serve-web-client';
import { shellIntegrationLaunch } from './shell-integration-launch';
import { startCacheInvalidationListener } from './start-cache-invalidation-listener';
import { startOutboxRelay } from './start-outbox-relay';
import { startServerPlugins } from './start-server-plugins';
import { buildTerminalEnv } from './terminal-env';
import { appRouter } from './trpc';
import { trpcErrorLogLine } from './trpc-error-log';
import { handleVideoRequest } from './video';
import { handleWallpaperRequest } from './wallpaper/handle-wallpaper-request';
import { withCorsHeaders } from './with-cors-headers';

// Fail fast at startup when DATABASE_URL/env is unconfigured; auth and
// server config are lazy so importing the router (CI smokes, no .env)
// never throws (#351).
const serverConfig = getServerConfig();
getAuth();
// RLS enforcement switch (DATABASE_RLS_ENFORCEMENT, default warn):
// enforce refuses startup unless the app pool is the non-owner
// NOBYPASSRLS app role; warn logs the bypass reasons and serves.
await assertRlsEnforcement();
// Multi-instance collaboration routing config (database.md §22):
// malformed DOCKFLOW_COLLAB_INSTANCES refuses startup, never a
// silently split document room.
resolveCollabRoute('startup-check', process.env);
for (const warning of serverConfig.warnings) console.warn(`[dockflow] ${warning}`);
// Remote login by local challenge signing (remote-login.ts): the
// client signs locally, only the signature travels, and the server
// verifies it against the system user's authorized_keys. Audience is
// this server's public origin; no session is minted here (#1630).
const handleRemoteLoginRequest = createRemoteLoginHandler({
  audience: serverConfig.publicUrl,
});
const ROOT = process.cwd();
const WATCH_IGNORED = new Set(['node_modules', '.git', '.postgres-data', 'dist', '.venv-litellm']);

type SocketData =
  | {
      kind: 'terminal' | 'watch';
      shell?: string | undefined;
      /** Profile argv from the terminal.profiles setting (validated). */
      shellArgs?: string[] | undefined;
      /** terminal.shellIntegration: inject OSC 633 prompt hooks. */
      shellIntegration?: boolean | undefined;
      shellIntegrationCleanup?: (() => void) | undefined;
      /** Active-repo root for new terminal sessions (repo selector),
       * overridden by a profile cwd when it resolves to a directory. */
      cwd?: string | undefined;
      /** Profile environment additions (validated, local terminals). */
      profileEnv?: Record<string, string> | undefined;
      /** SSH argv when the selected host is remote (.agents/requirements/ssh-hosts.md). */
      sshCommand?: string[] | undefined;
      sshEnv?: Record<string, string> | undefined;
      sshCleanup?: (() => Promise<void>) | undefined;
      /** Remote watch polling state (SSH slice 3). */
      watchHost?: HostInfo | undefined;
      watchTimer?: ReturnType<typeof setInterval> | undefined;
      watchSnapshot?: WatchSnapshot | undefined;
      terminal?: InstanceType<typeof Bun.Terminal> | undefined;
      proc?: ReturnType<typeof Bun.spawn> | undefined;
    }
  | BrowserSocketData
  | LspSocketData
  | CollaborationSocketData
  | DiagramCursorSocketData;

type Socket = Bun.ServerWebSocket<SocketData>;

const SETSID = process.platform === 'linux' ? Bun.which('setsid') : null;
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
        // Root data/ is app-internal runtime state (GitHub tokens, profile
        // mirrors, SQLite files) — never broadcast its paths.
        if (segments[0] === 'data') continue;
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
        path.join(ROOT, 'data'),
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

// Nodes backfill + blob GC + idempotency expiry sweep (idempotent,
// bounded, env-tunable; never blocks serving).
startDbMaintenance();
// Server scheduled table exports (PLAN row 55): due schedules run
// whether or not the table is open; results land as blob downloads.
startExportScheduleRunner();
// Cross-instance cache invalidation (database.md §17); TTL bounds
// staleness if the listener cannot connect.
void startCacheInvalidationListener().catch((error: unknown) => {
  console.error('[cache] invalidation listener failed to start:', error);
});
// Transactional outbox relay (issue #296): NOTIFY wake-up + poll
// fallback, leased claims, at-least-once delivery to the built-in
// consumers. Invalid relay env is loud, never a silent guess.
try {
  startOutboxRelay(builtInOutboxConsumers);
} catch (error) {
  console.error('[outbox] relay failed to start:', error);
}
// Background jobs worker (database.md §15/§19): NOTIFY wake-up +
// poll fallback, leased claims, built-in export/erasure/derivative
// handlers. Invalid worker env is loud, never a silent guess.
try {
  startJobsWorker(builtInJobHandlers);
} catch (error) {
  console.error('[jobs] worker failed to start:', error);
}
// Plugin loader (Cordis plan D4): folder scan composes the index,
// registers availability for plugins.state, enables server entries;
// drop-in folder changes re-compose live. Failure logs, core serves.
void startServerPlugins(ROOT).catch((error: unknown) => {
  console.error('[plugins] loader failed to start:', error);
});

const server = Bun.serve<SocketData>({
  // Localhost by default; HOST=0.0.0.0 exposes a standalone server
  // release on the network (.agents/requirements/release-assets.md).
  hostname: serverConfig.host,
  port: serverConfig.port,
  // Auth/tRPC under parallel-agent load can exceed Bun's 10s default;
  // timing out mid-request surfaces as proxy 504s in the client.
  idleTimeout: 120,
  async fetch(request, bunServer) {
    const url = new URL(request.url);
    // CORS preflight + CSRF/CSWSH origin gate (cors.ts): exact-origin
    // allowlist from PUBLIC_URL/TRUSTED_ORIGINS, credentialed remote
    // clients only from trusted origins, never `*`.
    const gate = corsGate(request, serverConfig.trustedOrigins);
    if (gate) return gate;
    const cors = (response: Response | null | undefined) =>
      response ? withCorsHeaders(request, response, serverConfig.trustedOrigins) : undefined;

    // OAuth discovery (RFC 8414/9728, database.md §22): public
    // metadata, readable cross-origin without credentials.
    if (
      url.pathname === '/.well-known/oauth-authorization-server' ||
      url.pathname === '/.well-known/oauth-protected-resource'
    ) {
      const metadata = oauthMetadata(
        request,
        url.pathname.endsWith('authorization-server') ? 'server' : 'resource',
      );
      const headers = new Headers(metadata.headers);
      headers.set('access-control-allow-origin', '*');
      return new Response(metadata.body, { status: metadata.status, headers });
    }

    if (url.pathname.startsWith('/api/oauth/')) {
      const capped = await capRequestBody(request, 64 * 1024);
      return cors(capped instanceof Response ? capped : await handleOauthRequest(capped));
    }

    if (url.pathname.startsWith('/api/remote-login/')) {
      const capped = await capRequestBody(request, 16 * 1024);
      if (capped instanceof Response) return cors(capped);
      const response = await handleRemoteLoginRequest(
        capped,
        bunServer.requestIP(request)?.address,
      );
      return cors(response ?? Response.json({ error: 'not found' }, { status: 404 }));
    }

    if (url.pathname.startsWith('/api/auth')) {
      const capped = await capRequestBody(request, 2 * 1024 * 1024);
      return cors(capped instanceof Response ? capped : await getAuth().handler(capped));
    }

    if (url.pathname === '/api/document/collaboration/route') {
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session) return cors(new Response('Sign in required', { status: 401 }));
      const documentId = url.searchParams.get('documentId')?.trim();
      if (!documentId) return cors(new Response('documentId required', { status: 400 }));
      return cors(Response.json(resolveCollabRoute(documentId, process.env)));
    }

    if (url.pathname === '/api/document/collaboration/ws') {
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session) return cors(new Response('Sign in required', { status: 401 }));
      const documentId = url.searchParams.get('documentId')?.trim();
      if (!documentId) return cors(new Response('documentId required', { status: 400 }));
      // Sticky owner only (database.md §22): a non-owner instance
      // refuses the room and names the owner, so presence/ops for one
      // document never split across instances.
      const route = resolveCollabRoute(documentId, process.env);
      if (!route.isLocal) {
        return cors(
          Response.json({ error: 'document owned by another instance', ...route }, { status: 409 }),
        );
      }
      const upgraded = bunServer.upgrade(request, {
        data: collaborationSocketData(
          documentId,
          session.user.id,
          session.user.name ?? session.user.email ?? 'Collaborator',
        ),
      });
      return upgraded ? undefined : cors(new Response('WebSocket upgrade failed', { status: 400 }));
    }

    if (url.pathname === '/api/diagram/cursors/ws') {
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session) return cors(new Response('Sign in required', { status: 401 }));
      // No trim/truncate: the room key must byte-match the documentKey
      // in client frames, or every frame drops on mismatch. Reject
      // overlong keys explicitly instead of silently shortening them.
      const documentKey = url.searchParams.get('documentKey');
      if (!documentKey) return cors(new Response('documentKey required', { status: 400 }));
      if (documentKey.length > DIAGRAM_CURSOR_MAX_DOCUMENT_KEY_CHARS)
        return cors(new Response('documentKey too long', { status: 400 }));
      const upgraded = bunServer.upgrade(request, {
        data: diagramCursorSocketData(
          documentKey,
          session.user.id,
          session.user.name ?? session.user.email ?? 'Editor',
        ),
      });
      return upgraded ? undefined : cors(new Response('WebSocket upgrade failed', { status: 400 }));
    }

    if (url.pathname === '/api/lsp/ws') {
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session) return cors(new Response('Sign in required', { status: 401 }));
      if (!(await hasHostAccess(session.user.id))) {
        return cors(new Response('Host access required', { status: 403 }));
      }
      try {
        const data = await lspSocketData(
          session.user.id,
          url.searchParams.get('server') ?? 'typescript',
        );
        const upgraded = bunServer.upgrade(request, { data });
        return upgraded
          ? undefined
          : cors(new Response('WebSocket upgrade failed', { status: 400 }));
      } catch (error) {
        return cors(
          new Response(error instanceof Error ? error.message : 'LSP unavailable', {
            status: 400,
          }),
        );
      }
    }

    if (url.pathname === '/api/terminal' || url.pathname === '/api/watch') {
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session) {
        return new Response('Sign in required', { status: 401 });
      }
      // Terminal + file watch are host access (.agents/requirements/host-access.md).
      if (!(await hasHostAccess(session.user.id))) {
        return cors(new Response('Host access required', { status: 403 }));
      }
      const kind = url.pathname === '/api/watch' ? 'watch' : 'terminal';
      // Optional shell from the terminal.shell setting; allowlisted below.
      const shell = url.searchParams.get('shell') ?? undefined;
      const shellArgs = parseTerminalArgsParam(url.searchParams.get('args'));
      const shellIntegration = url.searchParams.get('shellIntegration') === '1';
      const repoRoot = kind === 'terminal' ? await activeRepoRoot(session.user.id) : undefined;
      // Profile cwd/env apply to local terminals; SSH sessions keep the
      // host's default path and environment.
      const cwd =
        kind === 'terminal' ? resolveTerminalCwd(url.searchParams.get('cwd'), repoRoot) : undefined;
      const profileEnv =
        kind === 'terminal' ? parseTerminalEnvParam(url.searchParams.get('env')) : undefined;
      // SSH-first: a remote selected host makes new terminals ssh sessions.
      const requestedHostId = Number(url.searchParams.get('hostId'));
      const host =
        kind === 'terminal' && Number.isInteger(requestedHostId) && requestedHostId > 0
          ? ((await ownedHostById(session.user.id, requestedHostId)) ??
            (await effectiveHost(session.user.id)))
          : await effectiveHost(session.user.id);
      const credential =
        host.kind === 'ssh' && typeof host.id === 'number'
          ? getHostCredential(session.user.id, host.id)
          : null;
      const materialised = credential ? await materialiseCredential(credential) : null;
      const sshCommand =
        host && host.kind === 'ssh'
          ? [
              'ssh',
              ...sshArgs(host, [...(materialised?.args ?? []), '-tt']),
              host.defaultPath ? `cd ${shellQuote(host.defaultPath)} && exec $SHELL -i` : '',
            ].filter(Boolean)
          : undefined;
      const upgraded = bunServer.upgrade(request, {
        data: {
          kind,
          shell,
          shellArgs,
          shellIntegration,
          cwd,
          profileEnv,
          sshCommand,
          sshEnv:
            host.kind === 'ssh'
              ? { HOME: userSshHome(session.user.id), ...(materialised?.env ?? {}) }
              : materialised?.env,
          sshCleanup: materialised?.cleanup,
          watchHost: host.kind === 'ssh' ? host : undefined,
        },
      });
      return upgraded ? undefined : cors(new Response('WebSocket upgrade failed', { status: 400 }));
    }

    // Agent (LiteLLM gateway) — AI SDK UI message stream, session required.
    if (url.pathname === '/api/agent' && request.method === 'POST') {
      const requestId = resolveRequestId(request.headers.get('x-request-id'));
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session) {
        return cors(
          withRequestIdHeader(Response.json({ error: 'unauthorized' }, { status: 401 }), requestId),
        );
      }
      const capped = await capRequestBody(request, 32 * 1024 * 1024);
      return cors(
        withRequestIdHeader(
          capped instanceof Response
            ? capped
            : await runWithRlsContext({ userId: session.user.id }, () =>
                handleAgentRequest(capped, { session, headers: request.headers, requestId }),
              ),
          requestId,
        ),
      );
    }

    // ACP agent events (SSE), session required; 404 for unknown sessions
    // and sessions owned by another user.
    if (url.pathname === '/api/acp/events' && request.method === 'GET') {
      const session = await getAuth().api.getSession({ headers: request.headers });
      if (!session) {
        return cors(Response.json({ error: 'unauthorized' }, { status: 401 }));
      }
      const sessionId = url.searchParams.get('sessionId');
      const response = sessionId ? acpEventsResponse(sessionId, session.user.id) : null;
      return cors(response ?? Response.json({ error: 'unknown-session' }, { status: 404 }));
    }

    if (url.pathname.startsWith('/api/browser/')) {
      const session = await getAuth().api.getSession({ headers: request.headers });
      // 64 MB upstream body, base64-encoded, plus JSON envelope.
      const capped = await capRequestBody(request, 96 * 1024 * 1024);
      if (capped instanceof Response) return cors(capped);
      return cors(
        await handleBrowserRequest(capped, {
          session,
          upgrade: (data) => bunServer.upgrade(request, { data }),
        }),
      );
    }

    // Direct-HTTP music surfaces read tenant tables outside tRPC:
    // establish the verified session's RLS context (database.md
    // §15) around the handler; handlers still resolve the session
    // themselves for their 401 contract.
    const musicHandler = url.pathname.startsWith('/api/music/stream/')
      ? handleMusicStream
      : url.pathname.startsWith('/api/music/artwork/')
        ? handleMusicArtwork
        : url.pathname.startsWith('/api/music/radio/')
          ? handleMusicRadioStream
          : url.pathname.startsWith('/api/music/podcast-episode/')
            ? handleMusicPodcastEpisode
            : null;
    if (musicHandler) {
      const session = await getAuth().api.getSession({ headers: request.headers });
      const response = session
        ? await runWithRlsContext({ userId: session.user.id }, () => musicHandler(request))
        : await musicHandler(request);
      if (response) return cors(response);
    }

    if (url.pathname.startsWith('/api/video/')) {
      const response = await handleVideoRequest(request);
      if (response) return cors(response);
    }

    if (url.pathname.startsWith('/api/wallpaper/')) {
      const response = await handleWallpaperRequest(request);
      if (response) return cors(response);
    }

    if (url.pathname.startsWith('/api/pdf/')) {
      const response = await handlePdfRequest(request);
      if (response) return cors(response);
    }

    if (url.pathname === '/api/health') {
      // Healthy only when the database answers (resolve-health.ts):
      // unreachable/not-configured is ok:false + 503, body shape
      // stable so old and new supervisors both restart on it.
      const health = resolveHealth(await checkDatabase());
      // Through cors(): trusted origins (incl. the native shell)
      // get the exact-origin credentialed echo; a wildcard ACAO
      // fails credentialed health probes from the paired client.
      return cors(
        Response.json(
          { ok: health.ok, database: health.database },
          { status: health.status, headers: { 'cache-control': 'no-store' } },
        ),
      ) as Response;
    }

    // MCP server: entire app API as tools/resources/prompts
    // (.agents/requirements/mcp-app-api.md). Session cookie or bearer token.
    if (url.pathname === '/api/mcp') {
      const capped = await capRequestBody(request, 64 * 1024 * 1024);
      return cors(capped instanceof Response ? capped : await handleMcpRequest(capped));
    }

    if (url.pathname.startsWith('/api/trpc')) {
      // Largest legitimate payload: 48 MB base64 document/pdf upload.
      const capped = await capRequestBody(request, 64 * 1024 * 1024);
      if (capped instanceof Response) return cors(capped);
      // One correlation id per request (database.md §21), shared by
      // the error log line, the procedure context and the response
      // header echo.
      const requestId = resolveRequestId(capped.headers.get('x-request-id'));
      // One Idempotency-Key claims one mutation: a batched request
      // under one header is refused before any operation executes.
      const batchRefusal = idempotencyBatchRefusal(
        url.pathname,
        capped.headers.get('idempotency-key'),
      );
      if (batchRefusal) {
        return cors(
          withRequestIdHeader(Response.json({ error: batchRefusal }, { status: 400 }), requestId),
        );
      }
      return cors(
        withRequestIdHeader(
          await fetchRequestHandler({
            endpoint: '/api/trpc',
            req: capped,
            router: appRouter,
            // Internal procedure errors are logged with their path: a
            // silent 500 is undiagnosable from either side (client sees
            // an unnamed failed resource, server log stays empty).
            onError: ({ error, path, type }) => {
              const line = trpcErrorLogLine({
                code: error.code,
                message: error.message,
                path,
                type,
                requestId,
              });
              if (line) console.error(line);
            },
            createContext: async ({ req }) => ({
              session: await getAuth().api.getSession({ headers: req.headers }),
              headers: req.headers,
              // One key per mutation request (database contracts §8);
              // claimed generically in procedure.ts.
              idempotencyKey: req.headers.get('idempotency-key'),
              requestId,
            }),
          }),
          requestId,
        ),
      );
    }

    // Standalone server release: serve the built web client (dist/)
    // same-origin so relative /api calls work (release-assets plan).
    // Absent in dev, where Rsbuild serves the client and proxies /api.
    const webClient = serveWebClient(request, ROOT, serverConfig.clientDist);
    if (webClient) return webClient;

    return Response.json({ error: 'not found' }, { status: 404 });
  },
  websocket: {
    open(ws) {
      if (ws.data.kind === 'document-collaboration') {
        documentCollaborationHandlers.open(ws as never);
        return;
      }
      if (ws.data.kind === 'diagram-cursors') {
        diagramCursorHandlers.open(ws as never);
        return;
      }
      if (ws.data.kind === 'lsp') {
        lspWebSocketHandlers.open(ws as never);
        return;
      }
      if (ws.data.kind === 'browser-wisp' || ws.data.kind === 'browser-ws') {
        browserWebSocketHandlers.open(ws as never);
        return;
      }
      if (ws.data.kind === 'watch') {
        const data = ws.data;
        if (data.watchHost) {
          const host = data.watchHost;
          const poll = async () => {
            try {
              const next = await remoteWatchSnapshot(host);
              if (data.watchSnapshot) {
                const paths = diffWatchSnapshots(data.watchSnapshot, next);
                if (paths.length) ws.send(JSON.stringify({ type: 'change', paths }));
              }
              data.watchSnapshot = next;
            } catch {
              // Transient SSH failure: keep polling, next snapshot resyncs.
            }
          };
          fireAndForget('poll in index', poll());
          data.watchTimer = setInterval(() => void poll(), 3000);
        } else {
          watchSockets.add(ws);
          ensureWatcher();
        }
        return;
      }
      // Output coalescing, latency-first: a lone chunk (keystroke echo)
      // is sent immediately; chunks arriving within 4ms of the last send
      // (burst output) are batched into one frame, flushed at 64KB max.
      let pending: Uint8Array[] = [];
      let pendingBytes = 0;
      let lastSendAt = 0;
      let flushTimer: ReturnType<typeof setTimeout> | undefined;
      const flushOutput = () => {
        flushTimer = undefined;
        if (pendingBytes === 0) return;
        const merged = new Uint8Array(pendingBytes);
        let offset = 0;
        for (const chunk of pending) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        pending = [];
        pendingBytes = 0;
        lastSendAt = performance.now();
        ws.send(merged);
      };
      const terminal = new Bun.Terminal({
        cols: 100,
        rows: 30,
        name: 'xterm-256color',
        data(_term, data) {
          const now = performance.now();
          if (pendingBytes === 0 && now - lastSendAt >= 4) {
            lastSendAt = now;
            ws.send(data);
            return;
          }
          pending.push(data);
          pendingBytes += data.length;
          if (pendingBytes >= 65536) flushOutput();
          else if (!flushTimer) flushTimer = setTimeout(flushOutput, 4);
        },
      });
      const { shell, interactiveArgs } = resolveTerminalShell({
        requested: ws.data.shell,
        platform: process.platform,
        envShell: process.env.SHELL,
      });
      // Bun.Terminal allocates the PTY but does not make the child a
      // session leader with that PTY as controlling terminal, so bash
      // prints "cannot set terminal process group / no job control"
      // and Ctrl+Z/fg/bg break. setsid -c (util-linux) does both;
      // plain spawn elsewhere (macOS setsid has no -c).
      // Shell integration hooks are local-only; SSH sessions keep the
      // remote login shell (the client still parses OSC 633/7).
      const integration =
        ws.data.shellIntegration && !ws.data.sshCommand ? shellIntegrationLaunch(shell) : undefined;
      ws.data.shellIntegrationCleanup = integration?.cleanup;
      const localArgv = [
        shell,
        ...(ws.data.shellArgs ?? []),
        ...(integration?.args ?? []),
        ...interactiveArgs,
      ];
      const localCommand = SETSID ? [SETSID, '-c', ...localArgv] : localArgv;
      const command = ws.data.sshCommand ?? localCommand;
      const proc = Bun.spawn(command, {
        cwd: ws.data.cwd ?? process.cwd(),
        // allowlist — never server secrets; integration adds its flag
        env: {
          ...buildTerminalEnv(),
          ...(ws.data.sshCommand ? {} : (ws.data.profileEnv ?? {})),
          ...(integration?.env ?? {}),
          ...(ws.data.sshEnv ?? {}),
        },
        terminal,
      });
      ws.data.terminal = terminal;
      ws.data.proc = proc;
    },
    message(ws, message) {
      if (ws.data.kind === 'document-collaboration') {
        documentCollaborationHandlers.message(ws as never, message as string);
        return;
      }
      if (ws.data.kind === 'diagram-cursors') {
        diagramCursorHandlers.message(ws as never, message as string);
        return;
      }
      if (ws.data.kind === 'lsp') {
        fireAndForget(
          'message in index',
          lspWebSocketHandlers.message(ws as never, message as string),
        );
        return;
      }
      if (ws.data.kind === 'browser-wisp' || ws.data.kind === 'browser-ws') {
        browserWebSocketHandlers.message(ws as never, message);
        return;
      }
      if (ws.data.kind === 'watch') return;
      const terminal = ws.data.terminal;
      if (!terminal) return;
      // Binary frames are raw PTY input (keystrokes): write immediately,
      // no decode/JSON parse on the latency-critical path. Text frames
      // carry JSON control messages (resize; legacy input).
      if (typeof message !== 'string') {
        terminal.write(message);
        return;
      }
      const text = message;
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
      if (ws.data.kind === 'document-collaboration') {
        documentCollaborationHandlers.close(ws as never);
        return;
      }
      if (ws.data.kind === 'diagram-cursors') {
        diagramCursorHandlers.close(ws as never);
        return;
      }
      if (ws.data.kind === 'lsp') {
        lspWebSocketHandlers.close(ws as never);
        return;
      }
      if (ws.data.kind === 'browser-wisp' || ws.data.kind === 'browser-ws') {
        browserWebSocketHandlers.close(ws as never);
        return;
      }
      if (ws.data.kind === 'watch') {
        watchSockets.delete(ws);
        if (ws.data.watchTimer) clearInterval(ws.data.watchTimer);
        return;
      }
      ws.data.proc?.kill();
      ws.data.terminal?.close();
      ws.data.shellIntegrationCleanup?.();
      fireAndForget('ssh cleanup in index', ws.data.sshCleanup?.());
    },
  },
});

console.log(
  `Dockflow listening on http://${serverConfig.host}:${server.port} (public ${serverConfig.publicUrl}, sign-up ${serverConfig.signupMode})`,
);
