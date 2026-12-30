import type { RecipientTable } from './mailings';
import { CONTACT_FIELDS } from './mailings-recipients';
import { normalizeRecipientTable } from './normalize-recipient-table';

const clean = (value: unknown): string =>
  typeof value === 'string' ? value.trim().slice(0, 500) : '';

/** Contacts source: contact records become a recipient table. */
export function contactsToRecipientTable(contacts: unknown): RecipientTable {
  const list = Array.isArray(contacts) ? contacts : [];
  const records = list.slice(0, 5000).map((raw) => {
    const contact = (raw ?? {}) as Record<string, unknown>;
    const display = clean(contact.displayName).split(/\s+/).filter(Boolean);
    return {
      FirstName: clean(contact.givenName) || display[0] || '',
      LastName: clean(contact.surname) || display.slice(1).join(' '),
      Company: clean(contact.company),
      Address1: clean(contact.street),
      City: clean(contact.city),
      State: clean(contact.state),
      PostalCode: clean(contact.postalCode),
      Country: clean(contact.country),
      Email: clean(contact.email),
    };
  });
  return normalizeRecipientTable({ fields: [...CONTACT_FIELDS], records });
}
