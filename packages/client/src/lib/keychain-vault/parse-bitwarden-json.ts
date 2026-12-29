import { parseOtpInput } from '../keychain-otp';
import type { CardPayload, IdentityPayload, LoginPayload, NotePayload } from '../keychain-types';
import type { BitwardenItem } from './bitwarden-item';
import { buildImportedItem } from './build-imported-item';
import type { ImportedItem } from './imported-item';

/** Parse a Bitwarden (unencrypted) JSON export. */
export function parseBitwardenJson(text: string): ImportedItem[] {
  const data = JSON.parse(text) as {
    folders?: Array<{ id: string; name: string }>;
    items?: BitwardenItem[];
  };
  if (!Array.isArray(data.items)) throw new Error('Not a Bitwarden export (missing items)');
  const folderName = new Map((data.folders ?? []).map((folder) => [folder.id, folder.name]));
  const items: ImportedItem[] = [];
  for (const entry of data.items) {
    const base = {
      title: entry.name ?? '',
      folder: entry.folderId ? (folderName.get(entry.folderId) ?? '') : '',
      favourite: Boolean(entry.favorite),
    };
    if (entry.type === 1 && entry.login) {
      items.push(
        buildImportedItem({
          ...base,
          type: 'login',
          username: entry.login.username ?? '',
          urls: (entry.login.uris ?? []).map((uri) => uri.uri ?? '').filter(Boolean),
          payload: {
            password: entry.login.password ?? '',
            notes: entry.notes ?? '',
            totp: entry.login.totp ? parseOtpInput(entry.login.totp, entry.name ?? '') : null,
          } satisfies LoginPayload,
        }),
      );
    } else if (entry.type === 2) {
      items.push(
        buildImportedItem({
          ...base,
          type: 'note',
          payload: { body: entry.notes ?? '' } satisfies NotePayload,
        }),
      );
    } else if (entry.type === 3 && entry.card) {
      const expiry = [entry.card.expMonth, entry.card.expYear].filter(Boolean).join('/');
      items.push(
        buildImportedItem({
          ...base,
          type: 'card',
          payload: {
            cardholder: entry.card.cardholderName ?? '',
            number: entry.card.number ?? '',
            expiry,
            cvc: entry.card.code ?? '',
            pin: '',
            notes: entry.notes ?? '',
          } satisfies CardPayload,
        }),
      );
    } else if (entry.type === 4 && entry.identity) {
      const identity = entry.identity;
      items.push(
        buildImportedItem({
          ...base,
          type: 'identity',
          username: identity.email ?? '',
          payload: {
            firstName: identity.firstName ?? '',
            lastName: identity.lastName ?? '',
            email: identity.email ?? '',
            phone: identity.phone ?? '',
            address: [identity.address1, identity.address2, identity.address3]
              .filter(Boolean)
              .join(', '),
            city: identity.city ?? '',
            postalCode: identity.postalCode ?? '',
            country: identity.country ?? '',
            company: identity.company ?? '',
            notes: entry.notes ?? '',
          } satisfies IdentityPayload,
        }),
      );
    }
  }
  return items;
}
