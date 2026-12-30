import type { OpenSubtitlesCredential } from './opensubtitles-credential';

export function encodeOpenSubtitlesCredential(credential: OpenSubtitlesCredential): string {
  const record: Record<string, string> = {};
  if (credential.apiKey) record.apiKey = credential.apiKey;
  if (credential.password) record.password = credential.password;
  return JSON.stringify(record);
}
