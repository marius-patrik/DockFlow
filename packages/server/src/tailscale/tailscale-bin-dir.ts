import path from 'node:path';
import { tailscaleDataDir } from './tailscale-data-dir';

export function tailscaleBinDir(): string {
  return path.join(tailscaleDataDir(), 'bin');
}
