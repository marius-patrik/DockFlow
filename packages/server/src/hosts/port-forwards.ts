import type { HostInfo } from '@dockflow/lib/host-types';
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

export const forwards = new Map<
  string,
  { info: PortForward; proc: ReturnType<typeof Bun.spawn> }
>();
