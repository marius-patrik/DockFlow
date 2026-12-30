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
