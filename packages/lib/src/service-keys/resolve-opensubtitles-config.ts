/**
 * Non-secret OpenSubtitles config stored beside the encrypted
 * credential: the account username the download login uses. Search
 * needs only the API key, so the username stays optional until a
 * password is saved with it.
 */
export interface OpenSubtitlesConfig {
  username: string;
}

export function resolveOpenSubtitlesConfig(config: unknown): OpenSubtitlesConfig {
  const record = (config ?? {}) as Record<string, unknown>;
  const username = typeof record.username === 'string' ? record.username.trim() : '';
  if (username && /\s/.test(username)) {
    throw new Error('OpenSubtitles usernames contain no spaces — check the paste.');
  }
  if (username.length > 200) {
    throw new Error('That OpenSubtitles username looks wrong — paste it again.');
  }
  return { username };
}
