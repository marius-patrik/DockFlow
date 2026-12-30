import {
  type ProviderCredentials,
  resolveProviderCredentials,
} from '@dockflow/client/lib/video-subtitles';
import { readOpenSubtitlesUserCredentials } from './read-open-subtitles-user-credentials';

/**
 * Effective OpenSubtitles credentials for the account: its own Keychain
 * service key, decrypted server-side only. `.env` holds server secrets
 * only, so no OPENSUBTITLES_* credential is read — a shared host key or
 * account login would spend one person's quota (and download allowance)
 * on every account that has not saved its own.
 */
export async function resolveOpenSubtitlesCredentials(
  userId: string,
): Promise<
  ProviderCredentials & { status: ReturnType<typeof resolveProviderCredentials>['status'] }
> {
  return resolveProviderCredentials(await readOpenSubtitlesUserCredentials(userId));
}
