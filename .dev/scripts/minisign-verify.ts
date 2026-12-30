/**
 * Minisign signature verification for Dockflow update manifests.
 *
 * The shipped Tauri client updater signs bundles with a minisign
 * Ed25519 key whose private half is the CI secret
 * `TAURI_SIGNING_PRIVATE_KEY` and whose public half ships in
 * `apps/native/tauri.conf.json` (`plugins.updater.pubkey`). Host
 * update manifests reuse that same key (plan
 * `.agents/plans/update-and-version-switching.md`, decision
 * D1): CI signs `host-manifest.json` with the Tauri signer and any
 * host verifies it here against the shipped pubkey before trusting
 * a single asset URL or checksum. No second signing custody.
 *
 * Formats accepted, exactly as Tauri emits them:
 * - public key: base64 of the two-line minisign public-key file
 *   (the `tauri.conf.json` form), or that file's raw text;
 * - signature: base64 of the four-line minisign signature file
 *   (the `.sig` asset form), or that file's raw text.
 *
 * Both signature algorithms verify: `ED` (prehashed — Ed25519 over
 * BLAKE2b-512 of the message, what the Tauri signer produces) and
 * legacy `Ed` (Ed25519 over the message itself). The trusted
 * comment's global signature (over signature bytes + trusted
 * comment) is always checked, and the signature's key id must
 * match the public key's.
 */
import { createHash, createPublicKey, verify } from 'node:crypto';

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
