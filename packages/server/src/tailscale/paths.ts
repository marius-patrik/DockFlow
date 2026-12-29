import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

export function tailscaleDataDir(): string {
  return process.env.DOCKFLOW_TAILSCALE_DIR ?? path.join(ROOT, 'data', 'tailscale');
}

export function tailscaleBinDir(): string {
  return path.join(tailscaleDataDir(), 'bin');
}

export function tailscaleUserDir(userId: string): string {
  const safe = userId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80) || 'user';
  return path.join(tailscaleDataDir(), safe);
}

export interface TailscaleBinary {
  cli: string;
  daemon: string | null;
  mode: 'managed' | 'system';
}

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
