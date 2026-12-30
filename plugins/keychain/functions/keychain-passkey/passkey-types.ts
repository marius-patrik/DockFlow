import type { PasskeyPayload } from '../keychain-types';

export interface PasskeyCreateRequest {
  rpId: string;
  rpName: string;
  userHandle: string;
  userName: string;
  userDisplayName: string;
  /** base64url challenge from the relying party. */
  challenge: string;
  origin: string;
}

export interface PasskeyCreateResult {
  credentialId: string;
  clientDataJSON: string;
  attestationObject: string;
  authenticatorData: string;
  publicKeyAlgorithm: -7;
  transports: string[];
  /** Payload to persist (encrypted) as a vault item. */
  payload: PasskeyPayload;
}

export interface PasskeyGetRequest {
  rpId: string;
  challenge: string;
  origin: string;
  /** base64url credential ids the RP allows; empty = any for this RP. */
  allowCredentialIds: string[];
}

export interface PasskeyGetResult {
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  /** DER-encoded ECDSA signature, base64url. */
  signature: string;
  userHandle: string;
  /** Counter value used for this assertion; persist it back to the item. */
  counter: number;
}
