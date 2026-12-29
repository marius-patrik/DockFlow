/**
 * Encrypted scrobble credential shape (stored as the service-key
 * value, AES-GCM per account): ListenBrainz carries its user token;
 * Last.fm/Libre.fm carry the shared secret plus the session key the
 * web auth token flow returns. The API key itself is non-secret
 * config. Encoding is compact JSON so the one encrypted value holds
 * the pair; decoding is junk-tolerant for legacy/plain values.
 */
export interface ScrobbleCredential {
  token?: string;
  sharedSecret?: string;
  sessionKey?: string;
}

export function encodeScrobbleCredential(credential: ScrobbleCredential): string {
  const record: Record<string, string> = {};
  if (credential.token) record.token = credential.token;
  if (credential.sharedSecret) record.sharedSecret = credential.sharedSecret;
  if (credential.sessionKey) record.sessionKey = credential.sessionKey;
  return JSON.stringify(record);
}

export function decodeScrobbleCredential(value: string): ScrobbleCredential {
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      const credential: ScrobbleCredential = {};
      if (typeof parsed.token === 'string' && parsed.token) credential.token = parsed.token;
      if (typeof parsed.sharedSecret === 'string' && parsed.sharedSecret) {
        credential.sharedSecret = parsed.sharedSecret;
      }
      if (typeof parsed.sessionKey === 'string' && parsed.sessionKey) {
        credential.sessionKey = parsed.sessionKey;
      }
      if (Object.keys(credential).length > 0) return credential;
    }
  } catch {
    // Plain value: a ListenBrainz token pasted before encoding existed.
  }
  return value ? { token: value } : {};
}
