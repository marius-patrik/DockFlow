import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { clampAcpOutputByteLimit } from '../clamp-acp-output-byte-limit';
import { remotePathExpr } from '../hosts/remote-path-expr';
import { shellQuote } from '../hosts/shell-quote';
import { sshArgs } from '../hosts/ssh-args';
import { userSshHome } from '../hosts/user-ssh-home';
import { TERMINAL_TIMEOUT_MS } from './acp-constants';
import { type AcpSession, type AcpTerminal } from './acp-types';
import { remoteRel } from './remote-rel';
import type { HostInfo } from '@dockflow/client/lib/host-types';

export async function createRemoteTerminal(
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
    env: { PATH: process.env.PATH ?? '', HOME: host.ownerId ? userSshHome(host.ownerId) : '' },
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
