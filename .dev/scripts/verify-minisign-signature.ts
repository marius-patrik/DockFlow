import { createHash, createPublicKey, verify } from 'node:crypto';
import { ED25519_SPKI_PREFIX, type MinisignVerification } from './minisign-verify';
import { unwrapMinisignFile } from './minisign-verify-unwrap-minisign-file';
import { parseMinisignPublicKey } from './parse-minisign-public-key';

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
