import { sshArgs } from './ssh-args';
import { sshSpawnEnv } from './ssh-spawn-env';
import type { HostInfo } from '@dockflow/client/lib/host-types';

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
