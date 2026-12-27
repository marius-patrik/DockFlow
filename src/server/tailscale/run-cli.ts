import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { findTailscaleBinary, tailscaleUserDir } from './paths';

export interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

const daemons = new Map<string, ReturnType<typeof Bun.spawn>>();

function socketPath(userId: string): string {
  return path.join(tailscaleUserDir(userId), 'tailscaled.sock');
}

/**
 * Managed mode: one userspace-networking tailscaled per Dockflow
 * account, isolated state + LocalAPI socket, no root/TUN needed.
 * System mode: the host daemon owns the node; CLI talks to it.
 */
export async function ensureTailscaleDaemon(userId: string): Promise<string | null> {
  const binary = findTailscaleBinary();
  if (!binary || binary.mode === 'system') return null;
  if (!binary.daemon) return null;
  const dir = tailscaleUserDir(userId);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const socket = socketPath(userId);
  const existing = daemons.get(userId);
  if (existing && existing.exitCode === null && existsSync(socket)) return socket;
  const proc = Bun.spawn(
    [
      binary.daemon,
      '--tun=userspace-networking',
      `--state=${path.join(dir, 'tailscaled.state')}`,
      `--socket=${socket}`,
      `--statedir=${dir}`,
    ],
    { stdout: 'ignore', stderr: 'ignore', stdin: 'ignore' },
  );
  daemons.set(userId, proc);
  for (let attempt = 0; attempt < 50 && !existsSync(socket); attempt++) {
    await Bun.sleep(100);
    if (proc.exitCode !== null) break;
  }
  return existsSync(socket) ? socket : null;
}

export async function runTailscaleCli(
  userId: string,
  args: string[],
  timeoutMs = 30_000,
): Promise<CliResult> {
  const binary = findTailscaleBinary();
  if (!binary) return { exitCode: 127, stdout: '', stderr: 'tailscale binary not found' };
  const socket = binary.mode === 'managed' ? await ensureTailscaleDaemon(userId) : null;
  const argv = [binary.cli, ...(socket ? [`--socket=${socket}`] : []), ...args];
  const proc = Bun.spawn(argv, { stdout: 'pipe', stderr: 'pipe', stdin: 'ignore' });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return { exitCode, stdout, stderr };
  } finally {
    clearTimeout(timer);
  }
}

/** Interactive login runs in the background; status carries the auth URL. */
export async function startTailscaleLogin(userId: string, args: string[]): Promise<void> {
  const binary = findTailscaleBinary();
  if (!binary) throw new Error('tailscale binary not found');
  const socket = binary.mode === 'managed' ? await ensureTailscaleDaemon(userId) : null;
  Bun.spawn([binary.cli, ...(socket ? [`--socket=${socket}`] : []), ...args], {
    stdout: 'ignore',
    stderr: 'ignore',
    stdin: 'ignore',
  });
}
