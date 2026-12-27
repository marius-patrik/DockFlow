import { Encoder } from 'cbor-x';
import { base64UrlToBytes, bytesToBase64Url, randomBytes, utf8 } from './keychain-crypto';
import type { PasskeyPayload } from './keychain-types';

/**
 * Virtual WebAuthn authenticator.
 *
 * Dockflow acts as a platform authenticator: ES256 (ECDSA P-256) key pairs
 * are generated with WebCrypto, the private key lives only inside the
 * encrypted vault item payload, and attestation uses fmt "none" (no
 * attestation certificate — relying parties that require attestation will
 * reject these credentials, which is the standard trade-off for software
 * authenticators like Bitwarden/1Password browser extensions).
 *
 * The browser-side half is an injection script (see
 * `buildPasskeyInjectionScript`) that overrides
 * `navigator.credentials.create/get` in a page and forwards requests to
 * the Dockflow parent frame via postMessage. The parent must show a user
 * confirmation dialog (vault unlocked) before creating/signing — see
 * `components/keychain/passkey-confirm.tsx`. Transport (which frame, which
 * origin) is the browser integration's job; the protocol is documented in
 * the integration notes.
 */

// Canonical CBOR: plain maps, byte strings for Uint8Array, minimal lengths.
const cbor = new Encoder({
  useRecords: false,
  mapsAsObjects: false,
  tagUint8Array: false,
  variableMapSize: true,
});

const FLAG_USER_PRESENT = 0x01;
const FLAG_USER_VERIFIED = 0x04;
const FLAG_ATTESTED_CREDENTIAL_DATA = 0x40;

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

function clientDataJSON(
  type: 'webauthn.create' | 'webauthn.get',
  challenge: string,
  origin: string,
): Uint8Array {
  return utf8(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
}

async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
}

function uint32be(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, false);
  return bytes;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** COSE_Key for ES256: {1:2 (EC2), 3:-7 (ES256), -1:1 (P-256), -2:x, -3:y}. */
export function cosePublicKey(x: Uint8Array, y: Uint8Array): Uint8Array {
  return new Uint8Array(
    cbor.encode(
      new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, x],
        [-3, y],
      ]),
    ),
  );
}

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
  const authenticatorData = concat(
    rpIdHash,
    new Uint8Array([flags]),
    uint32be(0),
    new Uint8Array(16), // AAGUID: zero (no attestation)
    credentialIdLength,
    credentialId,
    cosePublicKey(base64UrlToBytes(publicKeyJwk.x), base64UrlToBytes(publicKeyJwk.y)),
  );
  const attestationObject = new Uint8Array(
    cbor.encode({ fmt: 'none', attStmt: {}, authData: authenticatorData }),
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

/** Convert a raw ECDSA r||s signature (WebCrypto) to ASN.1 DER (WebAuthn). */
export function ecdsaRawToDer(raw: Uint8Array): Uint8Array {
  const half = raw.length / 2;
  const integer = (bytes: Uint8Array): Uint8Array => {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start++;
    let value: Uint8Array = bytes.slice(start);
    if (value[0] & 0x80) value = concat(new Uint8Array([0]), value);
    return concat(new Uint8Array([0x02, value.length]), value);
  };
  const body = concat(integer(raw.slice(0, half)), integer(raw.slice(half)));
  return concat(new Uint8Array([0x30, body.length]), body);
}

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
  const authenticatorData = concat(rpIdHash, new Uint8Array([flags]), uint32be(counter));
  const clientData = clientDataJSON('webauthn.get', request.challenge, request.origin);
  const signed = concat(authenticatorData, await sha256(clientData));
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
  const hasAttested = (authData[32] & FLAG_ATTESTED_CREDENTIAL_DATA) !== 0;
  if (!hasAttested) {
    return {
      rpIdHash: authData.slice(0, 32),
      flags: authData[32],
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
    flags: authData[32],
    counter,
    aaguid: authData.slice(37, 53),
    credentialId: authData.slice(55, 55 + credentialIdLength),
    cosePublicKeyBytes: authData.slice(55 + credentialIdLength),
  };
}

// --- postMessage bridge protocol ----------------------------------------------

/**
 * Wire protocol between the injected page script and the Dockflow parent:
 *
 *   page -> parent: { source: 'dockflow-keychain', id, kind, request }
 *     kind 'passkey-create'  request: PasskeyCreateRequest (+ timeout?)
 *     kind 'passkey-get'     request: PasskeyGetRequest
 *     kind 'autofill-request' request: { host }   (see keychain-autofill)
 *     kind 'save-login'      request: { host, username, password }
 *   parent -> page: { source: 'dockflow-keychain-host', id, ok, result?, error? }
 *
 * Binary fields are base64url strings. The parent MUST verify the message
 * origin, require an unlocked vault, and get explicit user confirmation
 * before answering passkey/autofill/save requests.
 */
export const KEYCHAIN_MESSAGE_SOURCE = 'dockflow-keychain';
export const KEYCHAIN_HOST_SOURCE = 'dockflow-keychain-host';

export type KeychainBridgeKind =
  'passkey-create' | 'passkey-get' | 'autofill-request' | 'save-login';

export interface KeychainBridgeMessage {
  source: typeof KEYCHAIN_MESSAGE_SOURCE;
  id: string;
  kind: KeychainBridgeKind;
  request: unknown;
}

const KEYCHAIN_BRIDGE_KINDS: KeychainBridgeKind[] = [
  'passkey-create',
  'passkey-get',
  'autofill-request',
  'save-login',
];

export function isKeychainBridgeMessage(data: unknown): data is KeychainBridgeMessage {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Partial<KeychainBridgeMessage>;
  return (
    candidate.source === KEYCHAIN_MESSAGE_SOURCE &&
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    candidate.id.length <= 128 &&
    typeof candidate.kind === 'string' &&
    KEYCHAIN_BRIDGE_KINDS.includes(candidate.kind as KeychainBridgeKind) &&
    typeof candidate.request === 'object' &&
    candidate.request !== null
  );
}

/**
 * Page-side injection script: overrides `navigator.credentials.create/get`
 * for public-key requests, forwards them to the parent frame, and rebuilds
 * a PublicKeyCredential-shaped object from the parent's answer. Non-WebAuthn
 * calls fall through to the native implementation. Evaluate in the page
 * (main world) before the site's login code runs.
 */
export function buildPasskeyInjectionScript(parentOrigin: string): string {
  const trustedParentOrigin = JSON.stringify(parentOrigin);
  return `(() => {
  if (window.__dockflowKeychainInjected) return;
  window.__dockflowKeychainInjected = true;
  const b64url = (buf) => {
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  };
  const fromB64url = (value) => {
    const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  };
  const pending = new Map();
  window.addEventListener('message', (event) => {
    if (event.origin !== ${trustedParentOrigin}) return;
    if (event.source !== window.parent && event.source !== window.opener) return;
    const data = event.data;
    if (!data || data.source !== '${KEYCHAIN_HOST_SOURCE}') return;
    const entry = pending.get(data.id);
    if (!entry) return;
    pending.delete(data.id);
    if (data.ok) entry.resolve(data.result);
    else entry.reject(new DOMException(data.error || 'Keychain request denied', 'NotAllowedError'));
  });
  const ask = (kind, request) => new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    pending.set(id, { resolve, reject });
    const target = window.parent !== window ? window.parent : window.opener;
    if (!target) { pending.delete(id); reject(new DOMException('No Dockflow parent frame', 'NotAllowedError')); return; }
    target.postMessage({ source: '${KEYCHAIN_MESSAGE_SOURCE}', id, kind, request }, ${trustedParentOrigin});
    setTimeout(() => {
      if (pending.delete(id)) reject(new DOMException('Keychain request timed out', 'NotAllowedError'));
    }, 120000);
  });
  const nativeCreate = navigator.credentials.create.bind(navigator.credentials);
  const nativeGet = navigator.credentials.get.bind(navigator.credentials);
  navigator.credentials.create = async (options) => {
    const publicKey = options && options.publicKey;
    if (!publicKey) return nativeCreate(options);
    const result = await ask('passkey-create', {
      rpId: (publicKey.rp && publicKey.rp.id) || location.hostname,
      rpName: (publicKey.rp && publicKey.rp.name) || location.hostname,
      userHandle: b64url(publicKey.user.id),
      userName: publicKey.user.name || '',
      userDisplayName: publicKey.user.displayName || publicKey.user.name || '',
      challenge: b64url(publicKey.challenge),
      origin: location.origin,
    });
    return {
      id: result.credentialId,
      rawId: fromB64url(result.credentialId),
      type: 'public-key',
      authenticatorAttachment: 'platform',
      response: {
        clientDataJSON: fromB64url(result.clientDataJSON),
        attestationObject: fromB64url(result.attestationObject),
        getTransports: () => result.transports || ['internal'],
        getAuthenticatorData: () => fromB64url(result.authenticatorData),
        getPublicKeyAlgorithm: () => result.publicKeyAlgorithm,
        getPublicKey: () => null,
      },
      getClientExtensionResults: () => ({}),
    };
  };
  navigator.credentials.get = async (options) => {
    const publicKey = options && options.publicKey;
    if (!publicKey) return nativeGet(options);
    const result = await ask('passkey-get', {
      rpId: publicKey.rpId || location.hostname,
      challenge: b64url(publicKey.challenge),
      origin: location.origin,
      allowCredentialIds: (publicKey.allowCredentials || []).map((entry) => b64url(entry.id)),
    });
    return {
      id: result.credentialId,
      rawId: fromB64url(result.credentialId),
      type: 'public-key',
      authenticatorAttachment: 'platform',
      response: {
        clientDataJSON: fromB64url(result.clientDataJSON),
        authenticatorData: fromB64url(result.authenticatorData),
        signature: fromB64url(result.signature),
        userHandle: result.userHandle ? fromB64url(result.userHandle) : null,
      },
      getClientExtensionResults: () => ({}),
    };
  };
})();`;
}
