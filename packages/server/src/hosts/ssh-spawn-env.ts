import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';

/**
 * Environment for an ssh spawn: an allowlist from the server env,
 * never the full process.env — server secrets (DB URL, auth secret,
 * provider keys) and the server's ssh agent must not reach ssh or,
 * via SendEnv-style leaks, the remote. Caller extras are the
 * credential askpass channel only; they cannot reintroduce the
 * server agent or move HOME out of the account tree.
 */
const BASE_ALLOWLIST = ['PATH', 'LANG', 'TZ', 'TERM', 'TMPDIR'] as const;

export function sshSpawnEnv(
  ownerId: string,
  extra: Record<string, string> = {},
  base: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const dirs = ensureUserSshDirSync(ownerId);
  const env: Record<string, string> = {};
  for (const key of BASE_ALLOWLIST) {
    const value = base[key];
    if (value !== undefined) env[key] = value;
  }
  for (const [key, value] of Object.entries(base)) {
    if (value !== undefined && key.startsWith('LC_')) env[key] = value;
  }
  for (const [key, value] of Object.entries(extra)) {
    if (key === 'SSH_AUTH_SOCK' || key === 'SSH_AGENT_PID' || key === 'HOME') continue;
    env[key] = value;
  }
  env.HOME = dirs.home;
  return env;
}
