import { CANONICAL_FIELDS } from './mailings';
import { fold } from './mailings-fold';

/** Map canonical address fields onto source fields by folded name/aliases. */
export function matchFields(fields: string[]): Record<string, string | null> {
  const aliases: Record<string, string[]> = {
    FirstName: ['firstname', 'givenname', 'meno', 'jmeno'],
    LastName: ['lastname', 'surname', 'familyname', 'priezvisko', 'prijmeni'],
    Address1: ['address1', 'address', 'street', 'ulica', 'ulice'],
    PostalCode: ['postalcode', 'zip', 'zipcode', 'psc'],
    City: ['city', 'town', 'mesto'],
    Country: ['country', 'krajina', 'zeme'],
    Email: ['email', 'mail', 'emailaddress'],
    Company: ['company', 'organisation', 'organization', 'firma'],
  };
  const out: Record<string, string | null> = {};
  for (const canonical of CANONICAL_FIELDS) {
    const names = [fold(canonical), ...(aliases[canonical] ?? [])];
    out[canonical] = fields.find((f) => names.includes(fold(f))) ?? null;
  }
  return out;
}
