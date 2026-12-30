import { describe, expect, test } from 'bun:test';
import { addAddressField } from '../../../packages/client/src/lib/document/add-address-field';
import { addAddressRecord } from '../../../packages/client/src/lib/document/add-address-record';
import { classifyExistingList } from '../../../packages/client/src/lib/document/classify-existing-list';
import { contactsToRecipientTable } from '../../../packages/client/src/lib/document/contacts-to-recipient-table';
import { findRecipient } from '../../../packages/client/src/lib/document/find-recipient';
import { moveAddressField } from '../../../packages/client/src/lib/document/move-address-field';
import { newAddressList } from '../../../packages/client/src/lib/document/new-address-list';
import { planRecipientSource } from '../../../packages/client/src/lib/document/plan-recipient-source';
import { recipientTableFromExistingList } from '../../../packages/client/src/lib/document/recipient-table-from-existing-list';
import { removeAddressField } from '../../../packages/client/src/lib/document/remove-address-field';
import { renameAddressField } from '../../../packages/client/src/lib/document/rename-address-field';
import { setAddressCell } from '../../../packages/client/src/lib/document/set-address-cell';
import { setRecipientIncluded } from '../../../packages/client/src/lib/document/set-recipient-included';

describe('document mailings recipient sources', () => {
  test('classifies existing list sources with named routes', () => {
    expect(classifyExistingList('people.csv').route).toBe('parse-text');
    expect(classifyExistingList('people.xlsx')).toMatchObject({
      format: 'excel',
      route: 'server-convert',
    });
    expect(classifyExistingList('people.accdb').format).toBe('access');
    expect(classifyExistingList('mail.pst').route).toBe('contacts');
    expect(classifyExistingList('people.json').route).toBe('refused');
    expect(planRecipientSource('new-list').route).toBe('type-new');
    expect(planRecipientSource('contacts').route).toBe('contacts');
  });

  test('parses CSV lists and refuses binary lists by name', () => {
    const parsed = recipientTableFromExistingList('a.csv', 'FirstName,City\nEva,Košice');
    expect(parsed.table?.records[0]).toEqual({ FirstName: 'Eva', City: 'Košice' });
    const refused = recipientTableFromExistingList('a.xlsx', 'junk');
    expect(refused.table).toBeNull();
    expect(refused.plan.reason).toContain('server');
  });

  test('contacts become a recipient table with split display names', () => {
    const table = contactsToRecipientTable([
      { displayName: 'Ján Novák', email: 'jan@example.sk', city: 'Bratislava' },
      { givenName: 'Eva', surname: 'Horváthová', company: 'ACME' },
      'junk',
    ]);
    expect(table.records[0]?.FirstName).toBe('Ján');
    expect(table.records[0]?.LastName).toBe('Novák');
    expect(table.records[1]?.Company).toBe('ACME');
    expect(table.included).toEqual([true, true, true]);
  });

  test('address list editor adds renames reorders and removes columns', () => {
    let table = newAddressList(['FirstName', 'City']);
    table = setAddressCell(table, 0, 'FirstName', 'Eva').table;
    table = addAddressField(table, 'Email').table;
    expect(addAddressField(table, 'email').issues).toEqual(['duplicate-field:email']);
    table = renameAddressField(table, 'City', 'Town').table;
    table = moveAddressField(table, 'Email', 0).table;
    expect(table.fields).toEqual(['Email', 'FirstName', 'Town']);
    table = addAddressRecord(table, { FirstName: 'Ján', Town: 'Bratislava' }).table;
    expect(findRecipient(table, 'bratislava')).toEqual([1]);
    table = setRecipientIncluded(table, 1, false).table;
    expect(table.included).toEqual([true, false]);
    table = removeAddressField(table, 'Town').table;
    expect(table.fields).toEqual(['Email', 'FirstName']);
    expect(removeAddressField(table, 'Town').issues).toEqual(['unknown-field:Town']);
  });
});
