import type { HostInfo } from '@dockflow/client/lib/host-types';
import { sshArgs } from './ssh-args';
import { sshSpawnEnv } from './ssh-spawn-env';

export function spawnHost(host: HostInfo, command: string, stdin: boolean) {
  const argv = host.kind === 'local' ? ['sh', '-lc', command] : ['ssh', ...sshArgs(host), command];
  return Bun.spawn(argv, {
    ...(host.kind === 'ssh' && host.ownerId ? { env: sshSpawnEnv(host.ownerId) } : {}),
    stdin: stdin ? 'pipe' : 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });
}
