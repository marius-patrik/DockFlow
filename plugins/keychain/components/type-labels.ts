import type { KeychainItemType } from '@dockflow/plugin-keychain/functions/keychain-types';

export const TYPE_LABELS: Record<KeychainItemType, { key: string; fallback: string }> = {
  login: { key: 'keychain.type.login', fallback: 'Logins' },
  passkey: { key: 'keychain.type.passkey', fallback: 'Passkeys' },
  otp: { key: 'keychain.type.otp', fallback: 'One-time codes' },
  card: { key: 'keychain.type.card', fallback: 'Cards' },
  identity: { key: 'keychain.type.identity', fallback: 'Identities' },
  note: { key: 'keychain.type.note', fallback: 'Secure notes' },
  key: { key: 'keychain.type.key', fallback: 'API / SSH keys' },
};
