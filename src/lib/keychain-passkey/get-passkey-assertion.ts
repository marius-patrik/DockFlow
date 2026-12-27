import { bytesToBase64Url, utf8 } from '../keychain-crypto';
import type { PasskeyPayload } from '../keychain-types';
import { FLAG_USER_PRESENT, FLAG_USER_VERIFIED } from './authenticator-flags';
import { clientDataJSON } from './client-data-json';
import { concatBytes } from './concat-bytes';
import { ecdsaRawToDer } from './ecdsa-raw-to-der';
import type { PasskeyGetRequest, PasskeyGetResult } from './passkey-types';
import { sha256 } from './sha256';
import { uint32BigEndian } from './uint32-big-endian';

/**
 * Sign an assertion with a stored credential. The counter is incremented
 * before signing; the caller must persist `result.counter` back into the
 * vault item so clones/replays are detectable by the relying party.
 */
export async function getPasskeyAssertion(
  payload: PasskeyPayload,
  request: PasskeyGetRequest,
): Promise<PasskeyGetResult> {
  if (payload.rpId !== request.rpId) {
    throw new Error(`Credential is for ${payload.rpId}, not ${request.rpId}`);
  }
  const counter = payload.counter + 1;
  const rpIdHash = await sha256(utf8(request.rpId));
  const flags = FLAG_USER_PRESENT | FLAG_USER_VERIFIED;
  const authenticatorData = concatBytes(
    rpIdHash,
    new Uint8Array([flags]),
    uint32BigEndian(counter),
  );
  const clientData = clientDataJSON('webauthn.get', request.challenge, request.origin);
  const signed = concatBytes(authenticatorData, await sha256(clientData));
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    payload.privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const rawSignature = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      privateKey,
      signed as BufferSource,
    ),
  );
  return {
    credentialId: payload.credentialId,
    clientDataJSON: bytesToBase64Url(clientData),
    authenticatorData: bytesToBase64Url(authenticatorData),
    signature: bytesToBase64Url(ecdsaRawToDer(rawSignature)),
    userHandle: payload.userHandle,
    counter,
  };
}
