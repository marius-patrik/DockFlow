import { describe, expect, test } from 'bun:test';
import { isInternalTable } from '../../../packages/server/src/database/is-internal-table';
import { publicConnection } from '../../../packages/server/src/database/public-connection';

describe('database helpers', () => {
  test('internal tables are matched case-insensitively', () => {
    expect(isInternalTable('user')).toBe(true);
    expect(isInternalTable('USER_SETTINGS')).toBe(true);
    expect(isInternalTable('db_connections')).toBe(true);
    expect(isInternalTable('products')).toBe(false);
    expect(isInternalTable('user_backup')).toBe(false);
  });

  test('public connection never exposes the encrypted password', () => {
    const row = {
      id: 7,
      uuidId: null,
      userId: 'u1',
      workspaceId: '00000000-0000-7000-8000-000000000001',
      name: 'analytics',
      engine: 'postgres',
      host: 'db.example.com',
      port: 5432,
      database: 'analytics',
      username: 'reader',
      passwordEncrypted: 'ciphertext',
      ssl: true,
      filePath: null,
      createdAt: new Date('2026-12-27T10:00:00.000Z'),
      updatedAt: new Date('2026-12-27T11:00:00.000Z'),
    };
    const pub = publicConnection(row);
    expect(pub).toEqual({
      id: 7,
      name: 'analytics',
      engine: 'postgres',
      host: 'db.example.com',
      port: 5432,
      database: 'analytics',
      username: 'reader',
      hasPassword: true,
      ssl: true,
      filePath: null,
      createdAt: '2026-12-27T10:00:00.000Z',
      updatedAt: '2026-12-27T11:00:00.000Z',
    });
    expect(publicConnection({ ...row, passwordEncrypted: null }).hasPassword).toBe(false);
  });
});
