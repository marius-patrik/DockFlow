/**
 * Encrypted OpenSubtitles credential shape (stored as the service-key
 * value, AES-GCM per account): the API key (search) plus the account
 * password (download login). The username is non-secret config.
 * Encoding is compact JSON so the one encrypted value holds the pair;
 * a plain value reads as a bare API key.
 */
export interface OpenSubtitlesCredential {
  apiKey?: string;
  password?: string;
}

export function encodeOpenSubtitlesCredential(credential: OpenSubtitlesCredential): string {
  const record: Record<string, string> = {};
  if (credential.apiKey) record.apiKey = credential.apiKey;
  if (credential.password) record.password = credential.password;
  return JSON.stringify(record);
}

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
