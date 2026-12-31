import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { findTailscaleBinary } from './find-tailscale-binary';
import { daemonState, daemons } from './run-cli';
import { socks5PortFor } from './socks5-port-for';
import { tailscaleUserDir } from './tailscale-user-dir';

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
