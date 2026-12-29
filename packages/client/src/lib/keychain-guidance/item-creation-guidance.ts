import type { KeychainItemType } from '../keychain-types';

/** Creation guidance for one keychain item type: i18n keys, rendered in order. */
export interface ItemCreationGuidance {
  /** Key for the one-line purpose of this item type. */
  purposeKey: string;
  /** Keys for the concrete steps that make the item useful and safe. */
  stepKeys: readonly string[];
}

const GUIDANCE: Record<KeychainItemType, ItemCreationGuidance> = {
  login: {
    purposeKey: 'keychain.guidance.login.purpose',
    stepKeys: [
      'keychain.guidance.login.generate',
      'keychain.guidance.login.website',
      'keychain.guidance.login.totp',
    ],
  },
  passkey: {
    purposeKey: 'keychain.guidance.passkey.purpose',
    stepKeys: [
      'keychain.guidance.passkey.site',
      'keychain.guidance.passkey.account',
      'keychain.guidance.passkey.backup',
    ],
  },
  otp: {
    purposeKey: 'keychain.guidance.otp.purpose',
    stepKeys: [
      'keychain.guidance.otp.secret',
      'keychain.guidance.otp.verify',
      'keychain.guidance.otp.backupCodes',
    ],
  },
  card: {
    purposeKey: 'keychain.guidance.card.purpose',
    stepKeys: ['keychain.guidance.card.details', 'keychain.guidance.card.pin'],
  },
  identity: {
    purposeKey: 'keychain.guidance.identity.purpose',
    stepKeys: ['keychain.guidance.identity.autofill', 'keychain.guidance.identity.onlyNeeded'],
  },
  note: {
    purposeKey: 'keychain.guidance.note.purpose',
    stepKeys: ['keychain.guidance.note.title', 'keychain.guidance.note.recovery'],
  },
  key: {
    purposeKey: 'keychain.guidance.key.purpose',
    stepKeys: ['keychain.guidance.key.scope', 'keychain.guidance.key.rotate'],
  },
};

/** Guidance shown while creating a new item of `type` (TODO row 65). */
export function itemCreationGuidance(type: KeychainItemType): ItemCreationGuidance {
  return GUIDANCE[type];
}
