import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';

export function sshSpawnEnv(
  ownerId: string,
  extra: Record<string, string> = {},
  base: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const dirs = ensureUserSshDirSync(ownerId);
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(base)) {
    if (value !== undefined) env[key] = value;
  }
  delete env.SSH_AUTH_SOCK;
  delete env.SSH_AGENT_PID;
  return { ...env, ...extra, HOME: dirs.home };
}
