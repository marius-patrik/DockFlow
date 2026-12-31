import { describe, expect, test } from 'bun:test';
import type {
  DecryptedItem,
  VaultItemRecord,
  VaultRecord,
} from '@dockflow/plugin-keychain/functions/keychain-types';
import {
  parseBitwardenJson,
  parseCsv,
  parseCsvImport,
  parseImport,
  toPlaintextCsv,
  useVaultStore,
} from '@dockflow/plugin-keychain/functions/keychain-vault';

function resetStore() {
  useVaultStore.setState({
    status: 'unknown',
    vault: null,
    vaultKey: null,
    records: [],
    items: [],
    epoch: 0,
  });
}

describe('vault store (barrel)', () => {
  test('lock zeroes the key and drops plaintext; stale unlock is dropped', () => {
    resetStore();
    const vault = { id: 'vault-a' } as VaultRecord;
    useVaultStore.getState().setVault(vault);
    expect(useVaultStore.getState().status).toBe('locked');

    const key = new Uint8Array([1, 2, 3]);
    const epoch = useVaultStore.getState().epoch;
    expect(useVaultStore.getState().unlock(key, [], epoch)).toBe(true);
    expect(useVaultStore.getState().status).toBe('unlocked');

    useVaultStore.getState().lock();
    expect(useVaultStore.getState().status).toBe('locked');
    expect(useVaultStore.getState().vaultKey).toBeNull();
    expect([...key]).toEqual([0, 0, 0]);

    const staleKey = new Uint8Array([9, 9]);
    expect(useVaultStore.getState().unlock(staleKey, [], epoch)).toBe(false);
    expect([...staleKey]).toEqual([0, 0]);
    expect(useVaultStore.getState().status).toBe('locked');
  });

  test('vault identity change zeroes key material and clears records', () => {
    resetStore();
    useVaultStore.getState().setVault({ id: 'vault-a' } as VaultRecord);
    const key = new Uint8Array([4, 5]);
    useVaultStore.getState().unlock(key, []);
    useVaultStore.getState().setRecords([{ id: 'item-1' } as VaultItemRecord]);

    useVaultStore.getState().setVault({ id: 'vault-b' } as VaultRecord);
    const state = useVaultStore.getState();
    expect(state.status).toBe('locked');
    expect(state.records).toEqual([]);
    expect([...key]).toEqual([0, 0]);

    useVaultStore.getState().setVault(null);
    expect(useVaultStore.getState().status).toBe('no-vault');
  });
});

describe('import parsers (barrel)', () => {
  test('parseBitwardenJson maps login, note and card items with folders', () => {
    const items = parseBitwardenJson(
      JSON.stringify({
        folders: [{ id: 'f1', name: 'Work' }],
        items: [
          {
            type: 1,
            name: 'Example',
            folderId: 'f1',
            favorite: true,
            notes: 'a note',
            login: {
              username: 'user',
              password: 'hunter2',
              uris: [{ uri: 'https://example.com' }, { uri: null }],
            },
          },
          { type: 2, name: 'Memo', notes: 'body text' },
          {
            type: 3,
            name: 'Card',
            card: { cardholderName: 'P M', number: '4111', expMonth: '12', expYear: '2030' },
          },
          { type: 99, name: 'Unknown' },
        ],
      }),
    );
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      type: 'login',
      title: 'Example',
      username: 'user',
      urls: ['https://example.com'],
      folder: 'Work',
      favourite: true,
    });
    expect(items[1]).toMatchObject({ type: 'note', payload: { body: 'body text' } });
    expect(items[2]).toMatchObject({
      type: 'card',
      payload: { cardholder: 'P M', expiry: '12/2030' },
    });
    expect(() => parseBitwardenJson('{"nope":true}')).toThrow('Not a Bitwarden export');
  });

  test('parseCsv handles quotes, escaped quotes and CRLF', () => {
    expect(parseCsv('a,"b,c","d""e"\r\n1,2,3\n')).toEqual([
      ['a', 'b,c', 'd"e'],
      ['1', '2', '3'],
    ]);
  });

  test('parseCsvImport recognises headers and parseImport dispatches by content', () => {
    const csv = 'name,username,password,url,favorite\nExample,user,hunter2,https://example.com,1';
    const items = parseCsvImport(csv);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      type: 'login',
      title: 'Example',
      username: 'user',
      favourite: true,
      payload: { password: 'hunter2', totp: null },
    });
    expect(parseImport(csv)).toEqual(items);
    expect(parseImport('{"items":[]}')).toEqual([]);
    expect(() => parseCsvImport('x,y\n1,2')).toThrow('headers not recognised');
  });
});

describe('plaintext export (barrel)', () => {
  test('toPlaintextCsv quotes cells, exports OTP secret and skips trash', () => {
    const login = {
      record: {
        id: '1',
        type: 'login',
        title: 'Ex,ample',
        username: 'user',
        urls: ['https://example.com'],
        folder: 'Work',
        favourite: true,
        trashedAt: null,
      } as VaultItemRecord,
      payload: { password: 'hunter2', notes: 'say "hi"', totp: null },
    } satisfies DecryptedItem;
    const trashed = {
      record: { ...login.record, id: '2', trashedAt: '2026-12-27' } as VaultItemRecord,
      payload: login.payload,
    } satisfies DecryptedItem;
    const csv = toPlaintextCsv([login, trashed]);
    expect(csv.split('\n')).toEqual([
      'name,username,password,url,notes,totp,folder,favorite',
      '"Ex,ample",user,hunter2,https://example.com,"say ""hi""",,Work,1',
    ]);
  });
});
