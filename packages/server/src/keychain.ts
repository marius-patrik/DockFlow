/**
 * Keychain tRPC router. Zero-knowledge: every procedure is owner-scoped
 * (`userId` from the session, never from input) and only ciphertext +
 * plaintext list metadata cross the wire. The HIBP procedure is a
 * k-anonymity proxy: only a 5-char SHA-1 prefix reaches
 * api.pwnedpasswords.com, the suffix comparison happens client-side.
 */

export { keychainRouter } from './keychain/keychain-router';
