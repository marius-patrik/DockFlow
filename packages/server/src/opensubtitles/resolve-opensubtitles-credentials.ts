import {
  type ProviderCredentials,
  resolveProviderCredentials,
} from '@dockflow/client/lib/video-subtitles';
import { readOpenSubtitlesUserCredentials } from './read-opensubtitles-credentials';

/**
 * Effective OpenSubtitles credentials: the account's Keychain service
 * key wins per field; OPENSUBTITLES_* in .env is a server-secret
 * fallback for deployments that pre-configure a shared key.
 */
export function openSubtitlesEnvCredentials(): ProviderCredentials {
  return {
    apiKey: process.env.OPENSUBTITLES_API_KEY ?? null,
    username: process.env.OPENSUBTITLES_USERNAME ?? null,
    password: process.env.OPENSUBTITLES_PASSWORD ?? null,
  };
}

export async function resolveOpenSubtitlesCredentials(userId: string) {
  return resolveProviderCredentials(
    await readOpenSubtitlesUserCredentials(userId),
    openSubtitlesEnvCredentials(),
  );
}
