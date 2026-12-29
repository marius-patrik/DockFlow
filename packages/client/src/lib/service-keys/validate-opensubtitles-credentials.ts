import { normalizeServiceKeyValue } from './normalize-service-key-value';
import { resolveOpenSubtitlesConfig } from './resolve-opensubtitles-config';

/**
 * The account's OpenSubtitles credentials as one validated unit, shared
 * by every write path (Keychain service key, Video → Subtitles) so a
 * credential one surface accepts is never one the other rejects.
 * Search needs the API key alone; a saved password additionally needs
 * its username for the download login. Any field may be absent (the
 * account simply has not saved it yet); present fields must be usable.
 */
export interface OpenSubtitlesCredentials {
  apiKey: string | null;
  username: string | null;
  password: string | null;
}

export function validateOpenSubtitlesCredentials(
  credentials: Partial<OpenSubtitlesCredentials>,
): OpenSubtitlesCredentials {
  const apiKey = credentials.apiKey ? normalizeServiceKeyValue(credentials.apiKey) : null;
  const { username } = resolveOpenSubtitlesConfig({ username: credentials.username ?? '' });
  const password = credentials.password ? credentials.password : null;
  if (password !== null && password.length > 512) {
    throw new Error('That OpenSubtitles password looks wrong — paste it again.');
  }
  if (password && !username) {
    throw new Error('OpenSubtitles downloads need the account username beside the password.');
  }
  return { apiKey, username: username || null, password };
}
