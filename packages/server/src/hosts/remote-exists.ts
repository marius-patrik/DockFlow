import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { remoteStat } from './remote-stat';

export async function remoteExists(host: HostInfo, inputPath: string): Promise<boolean> {
  try {
    await remoteStat(host, inputPath);
    return true;
  } catch (error) {
    ignoreCaughtError(
      'remote exists in remote source',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return false;
  }
}
