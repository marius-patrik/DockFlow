/**
 * Keychain shared types.
 *
 * The server only ever stores ciphertext plus a small set of plaintext
 * metadata fields (title / username / urls / folder / tags / favourite /
 * type) so the item list can be searched and grouped without unlocking.
 * Everything sensitive lives in the encrypted payload (see
 * `keychain-crypto.ts`). That metadata tradeoff is deliberate and is
 * documented in the integration notes: a database leak reveals *which*
 * sites/accounts exist, but no passwords, secrets, notes or keys.
 */

export const KEYCHAIN_ITEM_TYPES = [
  'login',
  'passkey',
  'otp',
  'card',
  'identity',
  'note',
  'key',
] as const;

export type KeychainItemType = (typeof KEYCHAIN_ITEM_TYPES)[number];

/** Argon2id parameters, stored with the vault so they can be raised later. */
export interface KdfParams {
  algorithm: 'argon2id';
  /** Time cost (iterations). */
  t: number;
  /** Memory cost in KiB. */
  m: number;
  /** Parallelism (lanes). */
  p: number;
  /** Derived key length in bytes. */
  dkLen: number;
  /** Format version of the wrapped-key envelope. */
  version: 1;
}

/** Vault row as stored server-side / returned by the tRPC router. */
export interface VaultRecord {
  id: string;
  kdfSalt: string;
  kdfParams: KdfParams;
  /** base64(nonce || XChaCha20-Poly1305(KEK, vaultKey)). */
  wrappedKey: string;
  recoverySalt: string;
  /** base64(nonce || XChaCha20-Poly1305(recoveryKey-derived key, vaultKey)). */
  recoveryWrappedKey: string;
  createdAt: string;
  updatedAt: string;
}

/** Item row as stored server-side. `encryptedPayload` is the only secret. */
export interface VaultItemRecord {
  id: string;
  vaultId: string;
  type: KeychainItemType;
  /** Plaintext metadata (search/list) — see tradeoff note above. */
  title: string;
  username: string;
  urls: string[];
  folder: string;
  tags: string[];
  favourite: boolean;
  /** base64(nonce || XChaCha20-Poly1305(vaultKey, JSON payload)). */
  encryptedPayload: string;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One-time-password configuration; `secret` is base32. */
export interface OtpSecretConfig {
  kind: 'totp' | 'hotp';
  secret: string;
  issuer: string;
  label: string;
  algorithm: 'SHA1' | 'SHA256' | 'SHA512';
  digits: number;
  /** TOTP time-step in seconds. */
  period: number;
  /** HOTP counter (next value to use). */
  counter: number;
}

export interface LoginPayload {
  password: string;
  notes: string;
  totp: OtpSecretConfig | null;
}

export interface PasskeyPayload {
  rpId: string;
  rpName: string;
  userName: string;
  userDisplayName: string;
  /** base64url WebAuthn user handle. */
  userHandle: string;
  /** base64url credential id. */
  credentialId: string;
  /** ES256 private key as JWK. Only ever inside the encrypted payload. */
  privateKeyJwk: JsonWebKey;
  publicKeyJwk: JsonWebKey;
  /** WebAuthn signature counter; incremented on every assertion. */
  counter: number;
  notes: string;
}

export interface OtpPayload {
  otp: OtpSecretConfig;
  notes: string;
}

export interface CardPayload {
  cardholder: string;
  number: string;
  expiry: string;
  cvc: string;
  pin: string;
  notes: string;
}

export interface IdentityPayload {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  company: string;
  notes: string;
}

export interface NotePayload {
  body: string;
}

export interface KeyPayload {
  /** 'api' token or 'ssh' key pair. */
  kind: 'api' | 'ssh';
  secret: string;
  publicKey: string;
  passphrase: string;
  notes: string;
}

export type ItemPayload =
  | LoginPayload
  | PasskeyPayload
  | OtpPayload
  | CardPayload
  | IdentityPayload
  | NotePayload
  | KeyPayload;

/** A decrypted item: server metadata + plaintext payload (memory only). */
export interface DecryptedItem {
  record: VaultItemRecord;
  payload: ItemPayload;
}

export function emptyPayload(type: KeychainItemType): ItemPayload {
  switch (type) {
    case 'login':
      return { password: '', notes: '', totp: null } satisfies LoginPayload;
    case 'passkey':
      return {
        rpId: '',
        rpName: '',
        userName: '',
        userDisplayName: '',
        userHandle: '',
        credentialId: '',
        privateKeyJwk: {},
        publicKeyJwk: {},
        counter: 0,
        notes: '',
      } satisfies PasskeyPayload;
    case 'otp':
      return {
        otp: {
          kind: 'totp',
          secret: '',
          issuer: '',
          label: '',
          algorithm: 'SHA1',
          digits: 6,
          period: 30,
          counter: 0,
        },
        notes: '',
      } satisfies OtpPayload;
    case 'card':
      return {
        cardholder: '',
        number: '',
        expiry: '',
        cvc: '',
        pin: '',
        notes: '',
      } satisfies CardPayload;
    case 'identity':
      return {
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        address: '',
        city: '',
        postalCode: '',
        country: '',
        company: '',
        notes: '',
      } satisfies IdentityPayload;
    case 'note':
      return { body: '' } satisfies NotePayload;
    case 'key':
      return {
        kind: 'api',
        secret: '',
        publicKey: '',
        passphrase: '',
        notes: '',
      } satisfies KeyPayload;
  }
}
