import { FLAG_ATTESTED_CREDENTIAL_DATA } from './authenticator-flags';

/** Parse authenticatorData (used by the smoke script and diagnostics). */
export function parseAuthenticatorData(authData: Uint8Array): {
  rpIdHash: Uint8Array;
  flags: number;
  counter: number;
  aaguid: Uint8Array | null;
  credentialId: Uint8Array | null;
  cosePublicKeyBytes: Uint8Array | null;
} {
  const counter = new DataView(authData.buffer, authData.byteOffset).getUint32(33, false);
  const hasAttested = ((authData[32] ?? 0) & FLAG_ATTESTED_CREDENTIAL_DATA) !== 0;
  if (!hasAttested) {
    return {
      rpIdHash: authData.slice(0, 32),
      flags: authData[32] ?? 0,
      counter,
      aaguid: null,
      credentialId: null,
      cosePublicKeyBytes: null,
    };
  }
  const credentialIdLength = new DataView(authData.buffer, authData.byteOffset).getUint16(
    53,
    false,
  );
  return {
    rpIdHash: authData.slice(0, 32),
    flags: authData[32] ?? 0,
    counter,
    aaguid: authData.slice(37, 53),
    credentialId: authData.slice(55, 55 + credentialIdLength),
    cosePublicKeyBytes: authData.slice(55 + credentialIdLength),
  };
}
