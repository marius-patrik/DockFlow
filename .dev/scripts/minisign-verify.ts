/**
 * Minisign signature verification for Dockflow update manifests.
 *
 * The shipped Tauri client updater signs bundles with a minisign
 * Ed25519 key whose private half is the CI secret
 * `TAURI_SIGNING_PRIVATE_KEY` and whose public half ships in
 * `apps/native/tauri.conf.json` (`plugins.updater.pubkey`). Host
 * update manifests reuse that same key (plan
 * `.agents/notes/plans/update-and-version-switching.md`, decision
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
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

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

/** Tauri wraps minisign files in one base64 blob; raw text passes through. */
function unwrapMinisignFile(input: string, what: string): string[] {
  const trimmed = input.trim();
  const text = trimmed.includes('untrusted comment')
    ? trimmed
    : Buffer.from(trimmed, 'base64').toString('utf8').trim();
  const lines = text.split(/\r?\n/).map((line) => line.trim());
  if (!lines[0]?.startsWith('untrusted comment:') || !lines[1]) {
    throw new Error(`${what} is not a minisign file (missing untrusted comment / payload)`);
  }
  return lines;
}

export function parseMinisignPublicKey(input: string): MinisignPublicKey {
  const lines = unwrapMinisignFile(input, 'public key');
  const blob = Buffer.from(lines[1] as string, 'base64');
  if (blob.length !== 42 || blob.subarray(0, 2).toString('utf8') !== 'Ed') {
    throw new Error('public key payload is not a minisign Ed25519 key (expected 42 bytes, "Ed")');
  }
  return { keyId: blob.subarray(2, 10).toString('hex'), key: blob.subarray(10, 42) };
}

function ed25519Verify(publicKey: Buffer, message: Buffer, signature: Buffer): boolean {
  const key = createPublicKey({
    key: Buffer.concat([ED25519_SPKI_PREFIX, publicKey]),
    format: 'der',
    type: 'spki',
  });
  return verify(null, message, key, signature);
}

/**
 * Verify `signature` over the exact `message` bytes against
 * `publicKey`. Returns the key id and trusted comment on success;
 * throws a specific error on any mismatch — callers fail closed.
 */
export function verifyMinisignSignature(input: {
  message: Buffer;
  signature: string;
  publicKey: string;
}): MinisignVerification {
  const pub = parseMinisignPublicKey(input.publicKey);
  const lines = unwrapMinisignFile(input.signature, 'signature');
  const blob = Buffer.from(lines[1] as string, 'base64');
  if (blob.length !== 74) {
    throw new Error(`signature payload is ${blob.length} bytes, expected 74`);
  }
  const algorithm = blob.subarray(0, 2).toString('utf8');
  if (algorithm !== 'ED' && algorithm !== 'Ed') {
    throw new Error(`unsupported minisign signature algorithm "${algorithm}"`);
  }
  const keyId = blob.subarray(2, 10).toString('hex');
  if (keyId !== pub.keyId) {
    throw new Error(`signature key id ${keyId} does not match public key id ${pub.keyId}`);
  }
  const signature = blob.subarray(10, 74);
  const signed =
    algorithm === 'ED' ? createHash('blake2b512').update(input.message).digest() : input.message;
  if (!ed25519Verify(pub.key, signed, signature)) {
    throw new Error('minisign signature does not verify over the manifest bytes');
  }
  const trustedLine = lines[2] ?? '';
  if (!trustedLine.startsWith('trusted comment: ') || !lines[3]) {
    throw new Error('signature is missing its trusted comment / global signature');
  }
  const trustedComment = trustedLine.slice('trusted comment: '.length);
  const globalSignature = Buffer.from(lines[3], 'base64');
  if (globalSignature.length !== 64) {
    throw new Error(`global signature is ${globalSignature.length} bytes, expected 64`);
  }
  const globalMessage = Buffer.concat([signature, Buffer.from(trustedComment, 'utf8')]);
  if (!ed25519Verify(pub.key, globalMessage, globalSignature)) {
    throw new Error('minisign trusted comment does not verify');
  }
  return { keyId, trustedComment };
}
