import path from 'node:path';
import { tailscaleDataDir } from './tailscale-data-dir';

export function tailscaleUserDir(userId: string): string {
  const safe = userId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80) || 'user';
  return path.join(tailscaleDataDir(), safe);
}
