import type { KeychainBridgeKind, KeychainBridgeMessage } from './bridge-protocol';
import { KEYCHAIN_MESSAGE_SOURCE } from './bridge-protocol';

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
