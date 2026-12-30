import { describe, expect, test } from 'bun:test';
import {
  addAddressField,
  addAddressRecord,
  classifyExistingList,
  contactsToRecipientTable,
  findRecipient,
  moveAddressField,
  newAddressList,
  planRecipientSource,
  recipientTableFromExistingList,
  removeAddressField,
  renameAddressField,
  setAddressCell,
  setRecipientIncluded,
} from '../../../packages/client/src/lib/document/mailings-recipients';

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
