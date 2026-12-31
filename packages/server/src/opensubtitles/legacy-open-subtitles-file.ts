import path from 'node:path';

/**
 * The account's own OpenSubtitles credentials from its Keychain
 * service key (decrypted server-side only). A legacy plaintext file
 * from the pre-Keychain Video setting migrates into the encrypted
 * row on first read and is deleted; when the database is unavailable
 * the legacy values still resolve so subtitles keep working and the
 * migration retries on the next read.
 */
export function legacyOpenSubtitlesFile(userId: string): string {
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(process.cwd(), 'data', 'video-subtitle-provider', `${safe}.json`);
}
