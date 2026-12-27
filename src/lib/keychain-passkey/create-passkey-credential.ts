import { base64UrlToBytes, bytesToBase64Url, randomBytes, utf8 } from '../keychain-crypto';
import {
  FLAG_ATTESTED_CREDENTIAL_DATA,
  FLAG_USER_PRESENT,
  FLAG_USER_VERIFIED,
} from './authenticator-flags';
import { cborEncoder } from './cbor-encoder';
import { clientDataJSON } from './client-data-json';
import { concatBytes } from './concat-bytes';
import { cosePublicKey } from './cose-public-key';
import type { PasskeyCreateRequest, PasskeyCreateResult } from './passkey-types';
import { sha256 } from './sha256';
import { uint32BigEndian } from './uint32-big-endian';

/**
 * Create a credential: generate the key pair, build attested credential
 * data (RP ID hash, UP|UV|AT flags, counter 0, zero AAGUID, credential
 * id, COSE public key) and the fmt-"none" attestation object.
 */
export async function createPasskeyCredential(
  request: PasskeyCreateRequest,
): Promise<PasskeyCreateResult> {
  const keyPair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  if (!publicKeyJwk.x || !publicKeyJwk.y) throw new Error('Missing public key coordinates');

  const credentialId = randomBytes(32);
  const rpIdHash = await sha256(utf8(request.rpId));
  const flags = FLAG_USER_PRESENT | FLAG_USER_VERIFIED | FLAG_ATTESTED_CREDENTIAL_DATA;
  const credentialIdLength = new Uint8Array(2);
  new DataView(credentialIdLength.buffer).setUint16(0, credentialId.length, false);
  const authenticatorData = concatBytes(
    rpIdHash,
    new Uint8Array([flags]),
    uint32BigEndian(0),
    new Uint8Array(16), // AAGUID: zero (no attestation)
    credentialIdLength,
    credentialId,
    cosePublicKey(base64UrlToBytes(publicKeyJwk.x), base64UrlToBytes(publicKeyJwk.y)),
  );
  const attestationObject = new Uint8Array(
    cborEncoder.encode({ fmt: 'none', attStmt: {}, authData: authenticatorData }),
  );
  const credentialIdB64 = bytesToBase64Url(credentialId);
  return {
    credentialId: credentialIdB64,
    clientDataJSON: bytesToBase64Url(
      clientDataJSON('webauthn.create', request.challenge, request.origin),
    ),
    attestationObject: bytesToBase64Url(attestationObject),
    authenticatorData: bytesToBase64Url(authenticatorData),
    publicKeyAlgorithm: -7,
    transports: ['internal'],
    payload: {
      rpId: request.rpId,
      rpName: request.rpName,
      userName: request.userName,
      userDisplayName: request.userDisplayName,
      userHandle: request.userHandle,
      credentialId: credentialIdB64,
      privateKeyJwk,
      publicKeyJwk,
      counter: 0,
      notes: '',
    },
  };
}
