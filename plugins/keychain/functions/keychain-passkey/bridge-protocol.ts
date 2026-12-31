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
