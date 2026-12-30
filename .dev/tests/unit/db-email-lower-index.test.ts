import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { user } from '../../../packages/server/src/db/auth-schema';

/**
 * DB parity §6 (row 130): email identity is case-insensitive.
 * The plain `email` unique constraint is case-sensitive in
 * Postgres; the lower(email) expression unique index is what
 * stops User@… and user@… registering as two accounts.
 */
describe('user lower(email) unique index', () => {
  test('exists, is unique, and indexes the lower() expression', () => {
    const { indexes } = getTableConfig(user);
    const idx = indexes.find((i) => i.config.name === 'user_email_lower_idx');
    if (!idx) throw new Error('user_email_lower_idx missing');
    expect(idx.config.unique).toBe(true);
    const chunks = (
      idx.config.columns[0] as unknown as {
        queryChunks: { value?: string[]; name?: string }[];
      }
    ).queryChunks;
    const rendered = chunks.map((c) => c.value?.join('') ?? c.name ?? '').join('');
    expect(rendered).toBe('lower(email)');
  });
});
