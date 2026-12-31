import { chmod, writeFile } from 'node:fs/promises';
import { ensureUserSshDirSync } from './ensure-user-ssh-dir-sync';
import { validateSshConfigText } from './validate-ssh-config-text';

export async function writeUserSshConfig(userId: string, text: string): Promise<string> {
  const dirs = ensureUserSshDirSync(userId);
  const validated = validateSshConfigText(text, userId);
  await writeFile(dirs.config, validated, { mode: 0o600 });
  await chmod(dirs.config, 0o600);
  return validated;
}
