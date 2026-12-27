import { type ChildProcess, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Writable } from 'node:stream';
import {
  type ClientConnection,
  client,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type SessionUpdate,
} from '@agentclientprotocol/sdk';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import type { HostInfo } from '../lib/host-types';
import { clampAcpOutputByteLimit } from './clamp-acp-output-byte-limit';
import { effectiveHost } from './hosts/effective-host';
import { remoteRead, remoteWrite } from './hosts/remote-files';
import { remotePathExpr } from './hosts/remote-workspace';
import { runOnHost } from './hosts/run-on-host';
import { shellQuote, sshArgs } from './hosts/ssh-args';
import { dockflowMcpServersForAcp } from './mcp/acp-servers';
import { hostProcedure, protectedProcedure, t } from './procedure';
import { readBodyWithCap } from './read-body-with-cap';
import { assertWorkspacePathAllowed, isEnvFile, isInternalWorkspacePath } from './workspace-path';

/**
 * ACP (Agent Client Protocol) client: spawns coding agents (Claude Code,
 * Codex, Gemini CLI, or the bundled mock) as stdio subprocesses and bridges
 * them to the Chat panel.
 *
 * Flow: acp.start spawns + initialize + session/new (cwd = project root).
 * acp.prompt fires session/prompt; everything the agent streams back is
 * pushed to SSE subscribers of GET /api/acp/events?sessionId= as JSON
 * events:
 *   {type:'update', update}            session/update notification payload
 *   {type:'permission', requestId, request}  session/request_permission
 *   {type:'done', stopReason}          prompt turn finished
 *   {type:'error', message}            prompt/agent failure
 * The UI answers permissions via acp.permission and ends the agent with
 * acp.stop. Events are buffered per session so a late SSE subscriber still
 * sees the current turn.
 *
 * Client capabilities offered to agents: fs read/write text file (project
 * root only, .env* refused — same rules as src/server/files.ts) and a basic
 * terminal (spawn with output capture, cwd inside the project root).
 * Agents only ever spawn on explicit user action, with an allowlisted env.
 */

const ROOT = process.cwd();
const MAX_READ_BYTES = 1024 * 1024;
const MAX_WRITE_BYTES = 2_000_000;
const EVENT_BUFFER_CAP = 1000;
const PERMISSION_TIMEOUT_MS = 10 * 60 * 1000;
const TERMINAL_TIMEOUT_MS = 5 * 60 * 1000;
/** Agent stdout: one NDJSON line may not exceed this (runaway guard). */
const MAX_AGENT_LINE_BYTES = 8 * 1024 * 1024;

const START_TIMEOUT_MS = 30_000;

/** Env keys passed through to agent subprocesses (plus provider API keys). */
const AGENT_ENV_ALLOWLIST = [
  'PATH',
  'HOME',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'GEMINI_API_KEY',
] as const;

export interface AcpAgentPreset {
  id: string;
  label: string;
  command: string;
  args: string[];
  description: string;
}

/**
 * Agent presets. Commands are resolved on PATH; override a command with
 * ACP_CLAUDE_CODE_COMMAND / ACP_CODEX_COMMAND / ACP_GEMINI_COMMAND in .env
 * (e.g. an absolute path or an `npx` wrapper script).
 *
 * - claude-code: `claude-code-acp` from @zed-industries/claude-code-acp
 *   (npm i -g @zed-industries/claude-code-acp), uses ANTHROPIC_API_KEY or
 *   the local Claude Code login.
 * - codex: `codex-acp` from @zed-industries/codex-acp
 *   (npm i -g @zed-industries/codex-acp), uses OPENAI_API_KEY or Codex login.
 * - gemini: Gemini CLI's built-in ACP mode (npm i -g @google/gemini-cli),
 *   uses GEMINI_API_KEY or Google login.
 * - mock: bundled test agent (scripts/acp-mock-agent.ts), no keys needed.
 */
export function acpAgentPresets(): AcpAgentPreset[] {
  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      command: process.env.ACP_CLAUDE_CODE_COMMAND || 'claude-code-acp',
      args: [],
      description:
        'Anthropic Claude Code via @zed-industries/claude-code-acp (npm i -g @zed-industries/claude-code-acp)',
    },
    {
      id: 'codex',
      label: 'Codex',
      command: process.env.ACP_CODEX_COMMAND || 'codex-acp',
      args: [],
      description: 'Muse via @zed-industries/codex-acp (npm i -g @zed-industries/codex-acp)',
    },
    {
      id: 'gemini',
      label: 'Gemini CLI',
      command: process.env.ACP_GEMINI_COMMAND || 'gemini',
      args: ['--experimental-acp'],
      description: 'Google Gemini CLI in ACP mode (npm i -g @google/gemini-cli)',
    },
    {
      id: 'mock',
      label: 'Mock agent (test)',
      command: 'bun',
      args: ['run', 'scripts/acp-mock-agent.ts'],
      description: 'Bundled mock ACP agent for testing the wiring; no API keys needed',
    },
  ];
}

export type AcpEvent =
  | { type: 'update'; update: SessionUpdate }
  | { type: 'permission'; requestId: string; request: RequestPermissionRequest }
  | { type: 'done'; stopReason: string }
  | { type: 'error'; message: string };

interface PendingPermission {
  request: RequestPermissionRequest;
  resolve: (response: RequestPermissionResponse) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface AcpTerminal {
  proc: ChildProcess;
  /** Captured output as byte chunks, tail-trimmed to outputByteLimit. */
  outputChunks: Buffer[];
  outputBytes: number;
  truncated: boolean;
  outputByteLimit: number;
  exit: Promise<{ exitCode: number | null; signal: string | null }>;
  exited: { exitCode: number | null; signal: string | null } | null;
  timer: ReturnType<typeof setTimeout>;
}

interface AcpSession {
  /** Dockflow-side session id (returned to the UI). */
  id: string;
  /** Agent-side ACP session id from session/new. */
  acpSessionId: string;
  agentId: string;
  conversationId: number;
  userId: string;
  proc: ChildProcess;
  connection: ClientConnection;
  status: 'running' | 'error' | 'stopped';
  error?: string | undefined;
  prompting: boolean;
  createdAt: Date;
  stderrTail: string;
  events: AcpEvent[];
  listeners: Set<(event: AcpEvent) => void>;
  permissions: Map<string, PendingPermission>;
  terminals: Map<string, AcpTerminal>;
  /** Selected SSH host at start (SSH slice 3); undefined = Local. */
  host?: HostInfo | undefined;
  /** Agent cwd: local ROOT or resolved absolute remote root. */
  root: string;
}

const sessions = new Map<string, AcpSession>();

function agentEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of AGENT_ENV_ALLOWLIST) {
    const value = process.env[key];
    if (value) env[key] = value;
  }
  return env;
}

function emit(session: AcpSession, event: AcpEvent): void {
  session.events.push(event);
  if (session.events.length > EVENT_BUFFER_CAP) {
    session.events.splice(0, session.events.length - EVENT_BUFFER_CAP);
  }
  for (const listener of session.listeners) {
    try {
      listener(event);
    } catch {
      session.listeners.delete(listener);
    }
  }
}

// ---------------------------------------------------------------------------
// Path safety for fs/* and terminal cwd — shared workspace-path guard,
// adapted to ACP's absolute paths. Project root only; .env* (except
// .env.example) and app-internal directories (data/ incl. GitHub tokens,
// .git/, .postgres-data/) refused read and write, including via symlink.
// ---------------------------------------------------------------------------

async function resolveAgentPath(input: string, _write: boolean): Promise<string> {
  if (!input || input.includes('\0')) throw new Error('Invalid path');
  const abs = path.isAbsolute(input) ? path.resolve(input) : path.resolve(ROOT, input);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
    throw new Error(`Path escapes the project root: ${input}`);
  }
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  if (isEnvFile(rel)) throw new Error('Environment files are not accessible to agents');
  if (isInternalWorkspacePath(rel)) {
    throw new Error('App-internal directories are not accessible to agents');
  }
  // Shared guard: symlink-resolved target must stay in the root and must
  // not be an env file or internal directory (notes.txt -> .env and
  // link -> data/gh/... are both refused).
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  return abs;
}

// ---------------------------------------------------------------------------
// Session lifecycle (module functions; tRPC below adds auth/ownership)
// ---------------------------------------------------------------------------

/** The SDK request overloads surface session/new's response as unknown. */
function createdSessionId(created: unknown): string {
  if (
    created &&
    typeof created === 'object' &&
    'sessionId' in created &&
    typeof created.sessionId === 'string' &&
    created.sessionId
  ) {
    return created.sessionId;
  }
  throw new Error('Agent did not return a session id from session/new');
}

function sliceLines(content: string, line?: number | null, limit?: number | null): string {
  if (line == null && limit == null) return content;
  const lines = content.split('\n');
  const start = Math.max(0, (line ?? 1) - 1);
  return lines.slice(start, limit != null ? start + limit : undefined).join('\n');
}

/** Agent path (absolute remote or root-relative) → guarded root-relative. */
function remoteRel(session: AcpSession, input: string): string {
  if (!input || input.includes('\0')) throw new Error('Invalid path');
  const rel = input.startsWith(session.root + '/')
    ? input.slice(session.root.length + 1)
    : input === session.root
      ? ''
      : input.startsWith('/')
        ? (() => {
            throw new Error(`Path escapes the project root: ${input}`);
          })()
        : input;
  if (isEnvFile(rel) || isInternalWorkspacePath(rel)) {
    throw new Error('Environment/internal files are not accessible to agents');
  }
  return rel;
}

async function createRemoteTerminal(
  session: AcpSession,
  params: {
    command: string;
    args?: string[];
    cwd?: string | null;
    env?: { name: string; value: string }[] | null;
    outputByteLimit?: number | null;
  },
): Promise<{ terminalId: string }> {
  const host = session.host as HostInfo;
  const rel = params.cwd ? remoteRel(session, params.cwd) : '';
  const envPrefix = (params.env ?? [])
    .filter((e) => !/^(LD_|DYLD_)/.test(e.name) && /^[A-Za-z_][A-Za-z0-9_]*$/.test(e.name))
    .map((e) => `${e.name}=${shellQuote(e.value)}`)
    .join(' ');
  const command =
    `cd ${remotePathExpr({ ...host, defaultPath: session.root }, rel)} && ` +
    `${envPrefix ? `${envPrefix} ` : ''}exec ${[params.command, ...(params.args ?? [])].map(shellQuote).join(' ')}`;
  const terminalProc = spawn('ssh', [...sshArgs(host), command], {
    env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const terminalId = randomUUID();
  const outputByteLimit = clampAcpOutputByteLimit(params.outputByteLimit);
  const terminal: AcpTerminal = {
    proc: terminalProc,
    outputChunks: [],
    outputBytes: 0,
    truncated: false,
    outputByteLimit,
    exited: null,
    exit: new Promise((resolve) => {
      const done = (status: { exitCode: number | null; signal: string | null }) => {
        terminal.exited = status;
        resolve(status);
      };
      terminalProc.once('error', () => done({ exitCode: null, signal: null }));
      terminalProc.once('exit', (code, signal) => done({ exitCode: code, signal }));
    }),
    timer: setTimeout(() => terminalProc.kill('SIGKILL'), TERMINAL_TIMEOUT_MS),
  };
  const capture = (chunk: Buffer) => {
    terminal.outputChunks.push(chunk);
    terminal.outputBytes += chunk.length;
    while (terminal.outputBytes > outputByteLimit && terminal.outputChunks.length > 1) {
      const dropped = terminal.outputChunks.shift() as Buffer;
      terminal.outputBytes -= dropped.length;
      terminal.truncated = true;
    }
  };
  terminalProc.stdout?.on('data', capture);
  terminalProc.stderr?.on('data', capture);
  session.terminals.set(terminalId, terminal);
  return { terminalId };
}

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
  const args = preset.id === 'mock' ? ['run', 'scripts/acp-mock-agent.ts'] : preset.args;
  // Remote: agent binary runs on the selected host over system OpenSSH;
  // provider keys stay in the remote login environment, never in argv.
  const spawnCommand = remote ? 'ssh' : command;
  const spawnArgs = remote
    ? [
        ...sshArgs(remote),
        `cd ${shellQuote(root)} && exec ${[preset.command, ...preset.args].map(shellQuote).join(' ')}`,
      ]
    : args;
  const proc = spawn(spawnCommand, spawnArgs, {
    cwd: ROOT,
    env: remote ? { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' } : agentEnv(),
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

  const app = client({ name: 'dockflow' })
    .onNotification(methods.client.session.update, ({ params }) => {
      emit(session, { type: 'update', update: params.update });
    })
    .onRequest(methods.client.session.requestPermission, ({ params }) => {
      return new Promise<RequestPermissionResponse>((resolve) => {
        const requestId = randomUUID();
        const timer = setTimeout(() => {
          session.permissions.delete(requestId);
          resolve({ outcome: { outcome: 'cancelled' } });
        }, PERMISSION_TIMEOUT_MS);
        session.permissions.set(requestId, { request: params, resolve, timer });
        emit(session, { type: 'permission', requestId, request: params });
      });
    })
    .onRequest(methods.client.fs.readTextFile, async ({ params }) => {
      if (session.host) {
        const rel = remoteRel(session, params.path);
        const { content } = await remoteRead({ ...session.host, defaultPath: session.root }, rel);
        return { content: sliceLines(content, params.line, params.limit) };
      }
      const abs = await resolveAgentPath(params.path, false);
      // Stat first, then stream with cap: the 1 MB limit is enforced
      // before/while reading, never after loading the whole file.
      const info = await stat(abs);
      if (info.size > MAX_READ_BYTES) throw new Error('File is larger than 1 MB');
      const bytes = await readBodyWithCap(
        Readable.toWeb(createReadStream(abs)) as unknown as ReadableStream<Uint8Array>,
        MAX_READ_BYTES,
      );
      let content = Buffer.from(bytes).toString('utf8');
      if (params.line != null || params.limit != null) {
        const lines = content.split('\n');
        const start = Math.max(0, (params.line ?? 1) - 1);
        const end = params.limit != null ? start + params.limit : undefined;
        content = lines.slice(start, end).join('\n');
      }
      return { content };
    })
    .onRequest(methods.client.fs.writeTextFile, async ({ params }) => {
      if (Buffer.byteLength(params.content, 'utf8') > MAX_WRITE_BYTES) {
        throw new Error('Content is larger than 2 MB');
      }
      if (session.host) {
        await remoteWrite(
          { ...session.host, defaultPath: session.root },
          remoteRel(session, params.path),
          params.content,
        );
        return {};
      }
      const abs = await resolveAgentPath(params.path, true);
      await mkdir(path.dirname(abs), { recursive: true });
      await writeFile(abs, params.content, 'utf8');
      return {};
    })
    .onRequest(methods.client.terminal.create, async ({ params }) => {
      if (session.host) return createRemoteTerminal(session, params);
      const cwd = params.cwd ? await resolveAgentPath(params.cwd, false) : ROOT;
      const env = agentEnv();
      for (const entry of params.env ?? []) {
        // Agent-supplied vars are fine (it could set them in a shell anyway),
        // except loader injection vectors.
        if (!/^(LD_|DYLD_)/.test(entry.name)) env[entry.name] = entry.value;
      }
      const terminalProc = spawn(params.command, params.args ?? [], {
        cwd,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const terminalId = randomUUID();
      const outputByteLimit = clampAcpOutputByteLimit(params.outputByteLimit);
      const terminal: AcpTerminal = {
        proc: terminalProc,
        outputChunks: [],
        outputBytes: 0,
        truncated: false,
        outputByteLimit,
        exited: null,
        exit: new Promise((resolve) => {
          terminalProc.once('error', () => {
            const status = { exitCode: null, signal: null };
            terminal.exited = status;
            resolve(status);
          });
          terminalProc.once('exit', (code, signal) => {
            const status = { exitCode: code, signal };
            terminal.exited = status;
            resolve(status);
          });
        }),
        timer: setTimeout(() => {
          try {
            terminalProc.kill('SIGKILL');
          } catch {
            // Already gone.
          }
        }, TERMINAL_TIMEOUT_MS),
      };
      const capture = (chunk: Buffer) => {
        // Byte-counted tail: keep at most outputByteLimit bytes, trim
        // whole chunks from the front (no per-chunk re-encode of the
        // whole capture, which was quadratic).
        let piece = chunk;
        if (piece.length > outputByteLimit) {
          piece = piece.subarray(piece.length - outputByteLimit);
          terminal.truncated = true;
        }
        terminal.outputChunks.push(piece);
        terminal.outputBytes += piece.length;
        while (terminal.outputBytes > outputByteLimit && terminal.outputChunks.length > 1) {
          const dropped = terminal.outputChunks.shift() as Buffer;
          terminal.outputBytes -= dropped.length;
          terminal.truncated = true;
        }
        if (terminal.outputBytes > outputByteLimit) {
          const only = terminal.outputChunks[0] as Buffer;
          terminal.outputChunks[0] = only.subarray(only.length - outputByteLimit);
          terminal.outputBytes = outputByteLimit;
          terminal.truncated = true;
        }
      };
      terminalProc.stdout?.on('data', capture);
      terminalProc.stderr?.on('data', capture);
      session.terminals.set(terminalId, terminal);
      return { terminalId };
    })
    .onRequest(methods.client.terminal.output, ({ params }) => {
      const terminal = session.terminals.get(params.terminalId);
      if (!terminal) throw new Error(`Unknown terminal: ${params.terminalId}`);
      return {
        output: Buffer.concat(terminal.outputChunks, terminal.outputBytes).toString('utf8'),
        truncated: terminal.truncated,
        exitStatus: terminal.exited,
      };
    })
    .onRequest(methods.client.terminal.waitForExit, async ({ params }) => {
      const terminal = session.terminals.get(params.terminalId);
      if (!terminal) throw new Error(`Unknown terminal: ${params.terminalId}`);
      return terminal.exit;
    })
    .onRequest(methods.client.terminal.kill, ({ params }) => {
      const terminal = session.terminals.get(params.terminalId);
      if (!terminal) throw new Error(`Unknown terminal: ${params.terminalId}`);
      try {
        terminal.proc.kill();
      } catch {
        // Already gone.
      }
      return {};
    })
    .onRequest(methods.client.terminal.release, ({ params }) => {
      const terminal = session.terminals.get(params.terminalId);
      if (terminal) {
        clearTimeout(terminal.timer);
        try {
          terminal.proc.kill();
        } catch {
          // Already gone.
        }
        session.terminals.delete(params.terminalId);
      }
      return {};
    });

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
    emit(session, { type: 'error', message: session.error });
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
        clientInfo: { name: 'dockflow', version: '0.1.0' },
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

function requireSession(sessionId: string, userId?: string): AcpSession {
  const session = sessions.get(sessionId);
  if (!session || (userId !== undefined && session.userId !== userId)) {
    throw new Error(`Unknown ACP session: ${sessionId}`);
  }
  return session;
}

/**
 * Fire a prompt turn. Returns immediately; updates/done/error arrive as
 * events (SSE). Throws if a turn is already in progress.
 */
export function promptAcpSession(sessionId: string, text: string, userId?: string): void {
  const session = requireSession(sessionId, userId);
  if (session.status !== 'running') {
    throw new Error(session.error ?? `ACP session is ${session.status}`);
  }
  if (session.prompting) throw new Error('A prompt is already in progress for this session');
  session.prompting = true;
  session.connection.agent
    .request(methods.agent.session.prompt, {
      sessionId: session.acpSessionId,
      prompt: [{ type: 'text', text }],
    })
    .then((response) => {
      emit(session, { type: 'done', stopReason: response.stopReason });
    })
    .catch((error: unknown) => {
      // A crash already emitted its own error event via the exit handler.
      if (session.status === 'running') {
        emit(session, {
          type: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    })
    .finally(() => {
      session.prompting = false;
    });
}

export function resolveAcpPermission(
  sessionId: string,
  requestId: string,
  optionId: string | null,
  userId?: string,
): void {
  const session = requireSession(sessionId, userId);
  const pending = session.permissions.get(requestId);
  if (!pending) throw new Error(`Unknown permission request: ${requestId}`);
  session.permissions.delete(requestId);
  clearTimeout(pending.timer);
  pending.resolve(
    optionId
      ? { outcome: { outcome: 'selected', optionId } }
      : { outcome: { outcome: 'cancelled' } },
  );
}

export function stopAcpSession(sessionId: string, userId?: string): void {
  const session = requireSession(sessionId, userId);
  session.status = 'stopped';
  sessions.delete(sessionId);
  for (const pending of session.permissions.values()) {
    clearTimeout(pending.timer);
    pending.resolve({ outcome: { outcome: 'cancelled' } });
  }
  session.permissions.clear();
  for (const terminal of session.terminals.values()) {
    clearTimeout(terminal.timer);
    try {
      terminal.proc.kill();
    } catch {
      // Already gone.
    }
  }
  session.terminals.clear();
  // Best-effort cancel, then close the connection and kill the process.
  session.connection.agent
    .notify(methods.agent.session.cancel, { sessionId: session.acpSessionId })
    .catch(() => {});
  try {
    session.connection.close();
  } catch {
    // Already closed.
  }
  try {
    session.proc.kill();
  } catch {
    // Already gone.
  }
  emit(session, { type: 'done', stopReason: 'cancelled' });
  session.listeners.clear();
}

export function listAcpSessions(userId?: string) {
  return [...sessions.values()]
    .filter((session) => userId === undefined || session.userId === userId)
    .map((session) => ({
      sessionId: session.id,
      agentId: session.agentId,
      conversationId: session.conversationId,
      status: session.status,
      prompting: session.prompting,
      createdAt: session.createdAt.toISOString(),
      error: session.error ?? null,
    }));
}

/** Subscribe to a session's events (buffered replay first). For tests/SSE. */
export function subscribeAcpEvents(
  sessionId: string,
  listener: (event: AcpEvent) => void,
  userId?: string,
): () => void {
  const session = requireSession(sessionId, userId);
  for (const event of session.events) listener(event);
  session.listeners.add(listener);
  return () => session.listeners.delete(listener);
}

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

// ---------------------------------------------------------------------------
// tRPC `acp` router (auth + ownership; conversation ownership is enforced by
// chat.conversations when the UI creates the conversation — here we only
// bind the session to the signed-in user)
// ---------------------------------------------------------------------------

function toTrpcError(error: unknown): TRPCError {
  const message = error instanceof Error ? error.message : String(error);
  if (message.startsWith('Unknown ACP') || message.startsWith('Unknown permission')) {
    return new TRPCError({ code: 'NOT_FOUND', message });
  }
  if (message.includes('already in progress')) {
    return new TRPCError({ code: 'CONFLICT', message });
  }
  return new TRPCError({ code: 'BAD_GATEWAY', message });
}

export const acpRouter = t.router({
  agents: protectedProcedure.query(() => acpAgentPresets()),

  start: hostProcedure
    .input(z.object({ agentId: z.string().min(1), conversationId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await startAcpSession({
          agentId: input.agentId,
          conversationId: input.conversationId,
          userId: ctx.session.user.id,
        });
      } catch (error) {
        throw toTrpcError(error);
      }
    }),

  prompt: hostProcedure
    .input(z.object({ sessionId: z.string().min(1), text: z.string().min(1).max(100_000) }))
    .mutation(({ ctx, input }) => {
      try {
        promptAcpSession(input.sessionId, input.text, ctx.session.user.id);
        return { ok: true };
      } catch (error) {
        throw toTrpcError(error);
      }
    }),

  permission: hostProcedure
    .input(
      z.object({
        sessionId: z.string().min(1),
        requestId: z.string().min(1),
        optionId: z.string().nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      try {
        resolveAcpPermission(
          input.sessionId,
          input.requestId,
          input.optionId ?? null,
          ctx.session.user.id,
        );
        return { ok: true };
      } catch (error) {
        throw toTrpcError(error);
      }
    }),

  stop: protectedProcedure
    .input(z.object({ sessionId: z.string().min(1) }))
    .mutation(({ ctx, input }) => {
      try {
        stopAcpSession(input.sessionId, ctx.session.user.id);
        return { ok: true };
      } catch (error) {
        throw toTrpcError(error);
      }
    }),

  status: protectedProcedure.query(({ ctx }) => listAcpSessions(ctx.session.user.id)),
});
