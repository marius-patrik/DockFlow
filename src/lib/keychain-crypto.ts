/**
 * Keychain cryptography — everything happens client-side; the server only
 * stores ciphertext.
 *
 * Design (envelope encryption):
 * - A random 32-byte **vault key** encrypts every item payload with
 *   XChaCha20-Poly1305 and a fresh 24-byte nonce per encryption. The item
 *   id + type are bound as AAD, so ciphertexts cannot be transplanted
 *   between items.
 * - The vault key is **wrapped** (same AEAD) under a key-encryption key
 *   derived from the vault password with Argon2id (t=3, m=64 MiB, p=1;
 *   parameters + salt stored with the vault so they can be raised).
 *   Changing the password only re-wraps the vault key.
 * - A **recovery key** (160-bit Crockford base32, shown once) wraps the
 *   vault key a second time. It is high-entropy, so its wrapping key is
 *   derived with HKDF-SHA256 rather than a password KDF.
 * - Plaintext metadata (title/username/urls/folder/tags) is stored
 *   unencrypted for search; see `keychain-types.ts` for the tradeoff.

/**
 * Migration barrel: implementations live one function per file in
 * `./keychain-crypto/`; importers keep this stable path.
 */
export { base64ToBytes } from './keychain-crypto/base64-to-bytes';
export { base64UrlToBytes } from './keychain-crypto/base64-url-to-bytes';
export { buildEncryptedExport } from './keychain-crypto/build-encrypted-export';
export { bytesToBase64 } from './keychain-crypto/bytes-to-base64';
export { bytesToBase64Url } from './keychain-crypto/bytes-to-base64-url';
export { copySecret } from './keychain-crypto/copy-secret';
export { createVault } from './keychain-crypto/create-vault';
export type { CreatedVault } from './keychain-crypto/created-vault';
export { decryptItemPayload } from './keychain-crypto/decrypt-item-payload';
export { DEFAULT_GENERATOR_OPTIONS } from './keychain-crypto/default-generator-options';
export { DEFAULT_KDF_PARAMS } from './keychain-crypto/default-kdf-params';
export { deriveKek } from './keychain-crypto/derive-kek';
export { encryptItemPayload } from './keychain-crypto/encrypt-item-payload';
export type { EncryptedExport } from './keychain-crypto/encrypted-export';
export { generatePassphrase } from './keychain-crypto/generate-passphrase';
export { generatePassword } from './keychain-crypto/generate-password';
export { generateRecoveryKey } from './keychain-crypto/generate-recovery-key';
export type { GeneratorOptions } from './keychain-crypto/generator-options';
export { hibpCountInRange } from './keychain-crypto/hibp-count-in-range';
export type { HibpRange } from './keychain-crypto/hibp-range';
export { hibpRangeForPassword } from './keychain-crypto/hibp-range-for-password';
export { openEncryptedExport } from './keychain-crypto/open-encrypted-export';
export { parseRecoveryKey } from './keychain-crypto/parse-recovery-key';
export { type PasswordStrength, passwordStrength } from './keychain-crypto/password-strength';
export { randomBytes } from './keychain-crypto/random-bytes';
export { rewrapVaultKey } from './keychain-crypto/rewrap-vault-key';
export { rotateRecoveryKey } from './keychain-crypto/rotate-recovery-key';
export { startAutoLock } from './keychain-crypto/start-auto-lock';
export { unlockVault } from './keychain-crypto/unlock-vault';
export { unlockVaultWithRecoveryKey } from './keychain-crypto/unlock-vault-with-recovery-key';
export { utf8 } from './keychain-crypto/utf8';
