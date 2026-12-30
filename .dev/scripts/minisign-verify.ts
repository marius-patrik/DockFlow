/** DER prefix of an Ed25519 SubjectPublicKeyInfo, before the 32 raw bytes. */
export const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export interface MinisignPublicKey {
  /** Key id as lowercase hex, as stored in the key/signature blobs. */
  keyId: string;
  /** Raw 32-byte Ed25519 public key. */
  key: Buffer;
}

export interface MinisignVerification {
  keyId: string;
  trustedComment: string;
}
