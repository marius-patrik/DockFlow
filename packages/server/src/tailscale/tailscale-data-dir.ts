import path from 'node:path';
import { ROOT } from './paths';

export function tailscaleDataDir(): string {
  return process.env.DOCKFLOW_TAILSCALE_DIR ?? path.join(ROOT, 'data', 'tailscale');
}
