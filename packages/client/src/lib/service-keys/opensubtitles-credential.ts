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
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      const credential: OpenSubtitlesCredential = {};
      if (typeof parsed.apiKey === 'string' && parsed.apiKey) credential.apiKey = parsed.apiKey;
      if (typeof parsed.password === 'string' && parsed.password) {
        credential.password = parsed.password;
      }
      return credential;
    }
  } catch {
    // Plain value: a bare API key.
  }
  return value ? { apiKey: value } : {};
}
