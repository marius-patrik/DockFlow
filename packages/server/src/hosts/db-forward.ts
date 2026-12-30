import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { listPortForwards, startPortForward } from './port-forwards';

/**
 * Database via SSH forward (slice 4): a saved Postgres/MySQL
 * connection whose host is loopback means "the database on the
 * selected host" — when that host is SSH, Dockflow opens (and reuses)
 * an `ssh -N -L` forward bound to 127.0.0.1 and the driver connects
 * through it. Non-loopback connection hosts are already network
 * addresses and connect directly, exactly as on Local. No new
 * connection fields: loopback + selected host is the contract, and
 * switching host re-points the same saved connection.
 */

export function isLoopbackDbHost(host: string | null | undefined): boolean {
  const value = (host ?? '').trim().toLowerCase();
  return (
    value === '' ||
    value === 'localhost' ||
    value === '127.0.0.1' ||
    value === '::1' ||
    value === '[::1]'
  );
}

async function freeLocalPort(): Promise<number> {
  const server = Bun.listen({
    hostname: '127.0.0.1',
    port: 0,
    socket: { data() {} },
  });
  const port = server.port;
  server.stop(true);
  return port;
}

async function waitForPort(port: number, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      const socket = await Bun.connect({
        hostname: '127.0.0.1',
        port,
        socket: { data() {}, error() {} },
      });
      socket.end();
      return;
    } catch {
      if (Date.now() > deadline)
        throw new Error(`SSH forward to database did not open on 127.0.0.1:${port}`);
      await Bun.sleep(250);
    }
  }
}

/** Reuse or open the forward for (user, host, remote db endpoint). */
export async function ensureDbForward(
  userId: string,
  host: HostInfo,
  remotePort: number,
): Promise<number> {
  const existing = listPortForwards(userId).find(
    (f) => f.hostId === host.id && f.remoteHost === '127.0.0.1' && f.remotePort === remotePort,
  );
  if (existing) {
    const alive = await waitForPort(existing.localPort, 2_000).then(
      () => true,
      (error: unknown) => {
        ignoreCaughtError(
          'ensure db forward in db forward',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
        return false;
      },
    );
    if (alive) return existing.localPort;
  }
  const localPort = await freeLocalPort();
  startPortForward(userId, host, localPort, '127.0.0.1', remotePort);
  await waitForPort(localPort);
  return localPort;
}
