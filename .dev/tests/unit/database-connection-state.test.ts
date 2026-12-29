import { describe, expect, test } from 'bun:test';
import { databaseConnectionState } from '../../../packages/client/src/lib/panel-ux/database-connection-state';

describe('databaseConnectionState', () => {
  test('pending load is connecting, SSL visible before tables land', () => {
    expect(
      databaseConnectionState({
        connection: { ssl: true },
        tablesPending: true,
        tablesError: null,
      }),
    ).toEqual({ kind: 'connecting', ssl: true });
  });

  test('failed load is failed even while a retry is pending', () => {
    expect(
      databaseConnectionState({
        connection: { ssl: false },
        tablesPending: true,
        tablesError: new Error('refused'),
      }),
    ).toEqual({ kind: 'failed', ssl: false });
  });

  test('saved connection reports connected with its SSL flag', () => {
    expect(
      databaseConnectionState({
        connection: { ssl: true },
        tablesPending: false,
        tablesError: null,
      }),
    ).toEqual({ kind: 'connected', ssl: true, builtin: false });
  });

  test('built-in database reports connected, builtin, no SSL', () => {
    expect(
      databaseConnectionState({ connection: null, tablesPending: false, tablesError: null }),
    ).toEqual({ kind: 'connected', ssl: false, builtin: true });
  });
});
