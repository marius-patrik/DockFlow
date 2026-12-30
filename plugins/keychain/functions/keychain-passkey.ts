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
 * `plugins/keychain/components/passkey-confirm.tsx`. Transport (which frame, which
 * origin) is the browser integration's job; the protocol is documented in
 * the integration notes.
 */

export { KEYCHAIN_HOST_SOURCE } from './keychain-passkey/bridge-protocol';
export { buildPasskeyInjectionScript } from './keychain-passkey/build-passkey-injection-script';
export { createPasskeyCredential } from './keychain-passkey/create-passkey-credential';
export { ecdsaRawToDer } from './keychain-passkey/ecdsa-raw-to-der';
export { getPasskeyAssertion } from './keychain-passkey/get-passkey-assertion';
export { isKeychainBridgeMessage } from './keychain-passkey/is-keychain-bridge-message';
export { parseAuthenticatorData } from './keychain-passkey/parse-authenticator-data';
export type { PasskeyCreateRequest, PasskeyGetRequest } from './keychain-passkey/passkey-types';
