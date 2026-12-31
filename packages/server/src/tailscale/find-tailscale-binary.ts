import { existsSync } from 'node:fs';
import path from 'node:path';
import type { TailscaleBinary } from './paths';
import { tailscaleBinDir } from './tailscale-bin-dir';

/** Env override, then Dockflow-managed download, then system PATH. */
export function findTailscaleBinary(): TailscaleBinary | null {
  const env = process.env.DOCKFLOW_TAILSCALE_BIN;
  if (env && existsSync(env)) {
    const daemon = path.join(path.dirname(env), 'tailscaled');
    return { cli: env, daemon: existsSync(daemon) ? daemon : null, mode: 'managed' };
  }
  const managed = path.join(tailscaleBinDir(), 'tailscale');
  if (existsSync(managed)) {
    const daemon = path.join(tailscaleBinDir(), 'tailscaled');
    return { cli: managed, daemon: existsSync(daemon) ? daemon : null, mode: 'managed' };
  }
  const system = Bun.which('tailscale');
  if (system) {
    const daemon = Bun.which('tailscaled');
    return { cli: system, daemon, mode: 'system' };
  }
  return null;
}
