import type { OpenSubtitlesCredential } from './opensubtitles-credential';

export function decodeOpenSubtitlesCredential(value: string): OpenSubtitlesCredential {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (typeof parsed === 'string') return parsed ? { apiKey: parsed } : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const credential: OpenSubtitlesCredential = {};
      if (typeof record.apiKey === 'string' && record.apiKey) credential.apiKey = record.apiKey;
      if (typeof record.password === 'string' && record.password) {
        credential.password = record.password;
      }
      return credential;
    }
    // A bare numeric key still reads as a key; any other JSON scalar
    // or array is a malformed stored value, never a credential.
    if (typeof parsed !== 'number') return {};
  } catch {
    // Plain value: a bare API key.
  }
  return value ? { apiKey: value } : {};
}
