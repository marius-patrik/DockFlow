import { rm } from 'node:fs/promises';
import { legacyOpenSubtitlesFile } from './read-opensubtitles-credentials';

/**
 * Delete the pre-Keychain plaintext provider file for the account.
 * Every Keychain write/remove calls this so a stale plaintext copy can
 * neither linger beside the encrypted row nor resurrect credentials
 * the account just removed.
 */
export async function removeLegacyOpenSubtitlesFile(userId: string): Promise<void> {
  await rm(legacyOpenSubtitlesFile(userId), { force: true });
}
