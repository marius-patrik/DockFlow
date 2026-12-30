import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';

/** Account home for restricted-env spawns (terminal/ACP allowlists). */
export function userSshHome(userId: string): string {
  return ensureUserSshDirSync(userId).home;
}
