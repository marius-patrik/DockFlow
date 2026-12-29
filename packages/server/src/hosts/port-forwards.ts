import type { HostInfo } from '@dockflow/client/lib/host-types';
import { sshArgs } from './ssh-args';
import { sshSpawnEnv } from './user-ssh-dir';

export interface PortForward {
  id: string;
  userId: string;
  hostId: number;
  localPort: number;
  remoteHost: string;
  remotePort: number;
}

const forwards = new Map<string, { info: PortForward; proc: ReturnType<typeof Bun.spawn> }>();

/** ssh -N -L forwards, bound to 127.0.0.1 only. */
export function startPortForward(
  userId: string,
  host: HostInfo,
  localPort: number,
  remoteHost: string,
  remotePort: number,
): PortForward {
  const id = `${userId}:${host.id}:${localPort}`;
  forwards.get(id)?.proc.kill();
  const proc = Bun.spawn(
    ['ssh', ...sshArgs(host, ['-N', '-L', `127.0.0.1:${localPort}:${remoteHost}:${remotePort}`])],
    {
      ...(host.ownerId ? { env: sshSpawnEnv(host.ownerId) } : {}),
      stdin: 'ignore',
      stdout: 'ignore',
      stderr: 'ignore',
    },
  );
  const info: PortForward = {
    id,
    userId,
    hostId: host.id as number,
    localPort,
    remoteHost,
    remotePort,
  };
  forwards.set(id, { info, proc });
  proc.exited.then(() => {
    if (forwards.get(id)?.proc === proc) forwards.delete(id);
  });
  return info;
}

export function stopPortForward(userId: string, id: string): boolean {
  const entry = forwards.get(id);
  if (!entry || entry.info.userId !== userId) return false;
  entry.proc.kill();
  forwards.delete(id);
  return true;
}

export function listPortForwards(userId: string): PortForward[] {
  return [...forwards.values()].map((e) => e.info).filter((f) => f.userId === userId);
}
