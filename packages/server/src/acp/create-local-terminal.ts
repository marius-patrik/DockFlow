import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { clampAcpOutputByteLimit } from '../clamp-acp-output-byte-limit';
import { ROOT, TERMINAL_TIMEOUT_MS } from './acp-constants';
import type { AcpSession, AcpTerminal } from './acp-types';
import { agentEnv } from './agent-env';
import { resolveAgentPath } from './resolve-agent-path';

export async function createLocalTerminal(
  session: AcpSession,
  params: {
    command: string;
    args?: string[];
    cwd?: string | null;
    env?: { name: string; value: string }[] | null;
    outputByteLimit?: number | null;
  },
): Promise<{ terminalId: string }> {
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
}
