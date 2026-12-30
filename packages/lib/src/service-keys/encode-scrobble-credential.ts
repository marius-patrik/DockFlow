import type { ScrobbleCredential } from './scrobble-credential';

export function encodeScrobbleCredential(credential: ScrobbleCredential): string {
  const record: Record<string, string> = {};
  if (credential.token) record.token = credential.token;
  if (credential.sharedSecret) record.sharedSecret = credential.sharedSecret;
  if (credential.sessionKey) record.sessionKey = credential.sessionKey;
  return JSON.stringify(record);
}
