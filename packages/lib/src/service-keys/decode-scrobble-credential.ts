import type { ScrobbleCredential } from './scrobble-credential';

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
