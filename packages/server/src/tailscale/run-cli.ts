import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { findTailscaleBinary, tailscaleUserDir } from './paths';

export interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

const daemons = new Map<string, ReturnType<typeof Bun.spawn>>();
const daemonState = new Map<string, { restarts: number; startedAt: number; socks5Port: number }>();

/** Deterministic per-account SOCKS5 outbound port (tailnet egress for
 * server-side fetches/browser proxy without kernel TUN). */
export function socks5PortFor(userId: string): number {
  let hash = 0;
  for (const ch of userId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return 21000 + (hash % 4000);
}
export function daemonInfo(userId: string) {
  const proc = daemons.get(userId);
  const state = daemonState.get(userId);
  return {
    running: Boolean(proc && proc.exitCode === null),
    restarts: state?.restarts ?? 0,
    uptimeMs: state && proc?.exitCode === null ? Date.now() - state.startedAt : null,
    socks5: state ? `socks5://127.0.0.1:${state.socks5Port}` : null,
  };
}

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
  const socks5Port = socks5PortFor(userId);
  const proc = Bun.spawn(
    [
      binary.daemon,
      '--tun=userspace-networking',
      `--state=${path.join(dir, 'tailscaled.state')}`,
      `--socket=${socket}`,
      `--statedir=${dir}`,
      `--socks5-server=127.0.0.1:${socks5Port}`,
    ],
    { stdout: 'ignore', stderr: 'ignore', stdin: 'ignore' },
  );
  const previous = daemonState.get(userId);
  daemonState.set(userId, {
    restarts: previous ? previous.restarts + 1 : 0,
    startedAt: Date.now(),
    socks5Port,
  });
  daemons.set(userId, proc);
  // Supervision: a crashed managed daemon restarts on next CLI call
  // (ensureTailscaleDaemon) and immediately here with capped backoff,
  // so serve/share URL survives daemon crashes without user action.
  proc.exited.then(async () => {
    if (daemons.get(userId) !== proc) return;
    daemons.delete(userId);
    const restarts = daemonState.get(userId)?.restarts ?? 0;
    if (restarts >= 10) return;
    await Bun.sleep(Math.min(30_000, 1000 * 2 ** restarts));
    if (!daemons.has(userId))
      void ensureTailscaleDaemon(userId).catch((error: unknown) => {
        reportCaughtError('ensure tailscale daemon in run cli', error);
      });
  });
  for (let attempt = 0; attempt < 50 && !existsSync(socket); attempt++) {
    await Bun.sleep(100);
    if (proc.exitCode !== null) break;
  }
  return existsSync(socket) ? socket : null;
}

/**
 * Stop every managed per-account daemon after the managed binaries are
 * replaced (update apply / reinstall): a running tailscaled keeps
 * executing the old binary indefinitely, so without this the update
 * reports the new version while the node still runs the old one. The
 * next CLI call respawns the daemon from the new binary with the same
 * per-account state. Removing the map entry first keeps the crash
 * supervisor from restarting it as a "crash".
 */
export async function stopManagedTailscaleDaemons(): Promise<number> {
  const procs = [...daemons.values()];
  daemons.clear();
  for (const proc of procs) proc.kill();
  await Promise.all(
    procs.map((proc) =>
      proc.exited.catch((error: unknown) => {
        ignoreCaughtError(
          'stop managed tailscale daemons in run cli',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      }),
    ),
  );
  return procs.length;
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
