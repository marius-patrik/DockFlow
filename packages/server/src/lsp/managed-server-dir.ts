import path from 'node:path';
import { managedServersRoot } from './managed-servers-root';

export function managedServerDir(serverId: string): string {
  return path.join(managedServersRoot(), serverId);
}
