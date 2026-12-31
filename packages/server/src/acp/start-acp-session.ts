import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Readable, Writable } from 'node:stream';
import {
  type ClientConnection,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
} from '@agentclientprotocol/sdk';
import { serverAppVersion } from '../app-version';
import { effectiveHost } from '../hosts/effective-host';
import { remotePathExpr } from '../hosts/remote-path-expr';
import { runOnHost } from '../hosts/run-on-host';
import { shellQuote } from '../hosts/shell-quote';
import { sshArgs } from '../hosts/ssh-args';
import { userSshHome } from '../hosts/user-ssh-home';
import { dockflowMcpServersForAcp } from '../mcp/acp-servers';
import { acpAgentPresets } from './acp-agent-presets';
import { MAX_AGENT_LINE_BYTES, ROOT, START_TIMEOUT_MS } from './acp-constants';
import { sessions } from './acp-state';
import type { AcpSession } from './acp-types';
import { agentEnv } from './agent-env';
import { buildAcpClientApp } from './build-acp-client-app';
import { createdSessionId } from './created-session-id';
import { emitAcpEvent } from './emit-acp-event';

export async function startAcpSession(options: {
  agentId: string;
  conversationId: number;
  userId: string;
}): Promise<{ sessionId: string }> {
  const preset = acpAgentPresets().find((agent) => agent.id === options.agentId);
  if (!preset) throw new Error(`Unknown ACP agent: ${options.agentId}`);

  // The mock runs with this process's bun binary so it works even when
  // `bun` is not on the API server's PATH.
  const host = await effectiveHost(options.userId);
  const remote = host.kind === 'ssh' ? host : undefined;
  let root = ROOT;
  if (remote) {
    // Resolve the effective root to an absolute remote path for session/new.
    const pwd = await runOnHost(remote, `cd ${remotePathExpr(remote, '')} && pwd -P`);
    if (pwd.exitCode !== 0) {
      throw new Error(
        `Remote root unavailable on ${remote.name}: ${pwd.stderr.trim() || 'cd failed'}`,
      );
    }
    root = pwd.stdout.trim();
  }
  const command = preset.id === 'mock' ? process.execPath : preset.command;
  const args = preset.args;
  // Remote: agent binary runs on the selected host over system OpenSSH;
  // provider keys stay in the remote login environment, never in argv.
  const spawnCommand = remote ? 'ssh' : command;
  const spawnArgs = remote
    ? [
        ...sshArgs(remote),
        `cd ${shellQuote(root)} && exec ${[preset.command, ...(preset.id === 'mock' ? ['run', 'packages/server/src/acp/mock-agent.ts'] : preset.args)].map(shellQuote).join(' ')}`,
      ]
    : args;
  const proc = spawn(spawnCommand, spawnArgs, {
    cwd: ROOT,
    env: remote
      ? { PATH: process.env.PATH ?? '', HOME: remote.ownerId ? userSshHome(remote.ownerId) : '' }
      : agentEnv(),
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const session: AcpSession = {
    id: randomUUID(),
    acpSessionId: '',
    agentId: preset.id,
    conversationId: options.conversationId,
    userId: options.userId,
    proc,
    // Assigned below once the client app is connected.
    connection: undefined as unknown as ClientConnection,
    status: 'running',
    prompting: false,
    createdAt: new Date(),
    stderrTail: '',
    events: [],
    listeners: new Set(),
    permissions: new Map(),
    terminals: new Map(),
    host: remote,
    root,
  };

  proc.stderr?.on('data', (chunk: Buffer) => {
    // Slice the chunk before concatenating so a huge stderr write is
    // never fully materialised into the tail string.
    const tail = chunk.subarray(-4000).toString('utf8');
    session.stderrTail = (session.stderrTail + tail).slice(-4000);
  });

  const failStart = (message: string): Error => {
    session.status = 'error';
    session.error = message;
    try {
      proc.kill();
    } catch {
      // Already gone.
    }
    return new Error(message);
  };

  // Spawn failure (ENOENT etc.) surfaces asynchronously; race it against
  // initialize so a missing binary is a clean error, not a hang.
  const spawnError = new Promise<never>((_resolve, reject) => {
    proc.once('error', (error: NodeJS.ErrnoException) => {
      const hint =
        error.code === 'ENOENT'
          ? ` — is "${preset.command}" installed and on PATH? (${preset.description})`
          : '';
      reject(new Error(`Failed to spawn ${preset.label}: ${error.message}${hint}`));
    });
  });
  // Avoid an unhandled rejection if the error arrives after a clean start;
  // the exit handler below reports crashes from then on.
  spawnError.catch(() => {});

  if (!proc.stdin || !proc.stdout) {
    throw failStart(`Failed to spawn ${preset.label}: no stdio pipes`);
  }

  const app = buildAcpClientApp(session);
  // Cap one NDJSON line from the agent: a runaway agent emitting an
  // unterminated line would otherwise grow the SDK's buffer without
  // bound. Over-cap kills the agent; the exit handler reports it.
  let lineBytes = 0;
  const lineCap = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      for (const byte of chunk) {
        lineBytes = byte === 0x0a ? 0 : lineBytes + 1;
        if (lineBytes > MAX_AGENT_LINE_BYTES) {
          try {
            proc.kill('SIGKILL');
          } catch {
            // Already gone.
          }
          controller.error(new Error('Agent output line exceeds 8 MB cap'));
          return;
        }
      }
      controller.enqueue(chunk);
    },
  });
  const stream = ndJsonStream(
    Writable.toWeb(proc.stdin) as unknown as WritableStream<Uint8Array>,
    (Readable.toWeb(proc.stdout) as unknown as ReadableStream<Uint8Array>).pipeThrough(lineCap),
  );
  const connection = app.connect(stream);
  session.connection = connection;

  proc.once('exit', (code, signal) => {
    if (session.status !== 'running') return;
    session.status = 'error';
    const detail = session.stderrTail.trim().split('\n').slice(-3).join(' ');
    session.error =
      `Agent ${preset.label} exited (code ${code ?? 'null'}${signal ? `, signal ${signal}` : ''})` +
      (detail ? `: ${detail}` : '');
    // Unblock anything waiting on the UI / agent.
    for (const pending of session.permissions.values()) {
      clearTimeout(pending.timer);
      pending.resolve({ outcome: { outcome: 'cancelled' } });
    }
    session.permissions.clear();
    emitAcpEvent(session, { type: 'error', message: session.error });
  });

  const withTimeout = <T>(promise: Promise<T>, label: string): Promise<T> =>
    Promise.race([
      promise,
      spawnError,
      new Promise<never>((_resolve, reject) =>
        setTimeout(
          () => reject(new Error(`${preset.label} did not answer ${label} within 30s`)),
          START_TIMEOUT_MS,
        ),
      ),
    ]);

  try {
    await withTimeout(
      connection.agent.request(methods.agent.initialize, {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {
          fs: { readTextFile: true, writeTextFile: true },
          terminal: true,
        },
        clientInfo: { name: 'dockflow', version: serverAppVersion() },
      }),
      'initialize',
    );
    const created = await withTimeout(
      connection.agent.request(methods.agent.session.new, {
        cwd: root,
        // Dockflow itself as MCP server (entire app API) when a bearer
        // token is configured; empty otherwise.
        mcpServers: dockflowMcpServersForAcp(),
      }),
      'session/new',
    );
    session.acpSessionId = createdSessionId(created);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const detail = session.stderrTail.trim().split('\n').slice(-3).join(' ');
    throw failStart(detail && !message.includes(detail) ? `${message} (${detail})` : message);
  }

  sessions.set(session.id, session);
  return { sessionId: session.id };
}
