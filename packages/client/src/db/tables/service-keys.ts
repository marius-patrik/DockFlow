import { index, jsonb, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7PrimaryKey } from '../uuidv7';

/**
 * Per-user service API keys (.agents/notes/requirements/service-keys.md):
 * one row per (account, service). `valueEncrypted` is AES-256-GCM
 * ciphertext (shared encryptPassword helper, same custody as GitHub
 * connection tokens) decrypted only server-side at call time; `hint`
 * is the last four characters for display; `config` holds non-secret
 * per-service options (AI provider/base URL/default model). No
 * procedure returns the plaintext.
 */
export const serviceKeys = pgTable(
  'service_keys',
  {
    id: uuidv7PrimaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    service: text('service').notNull(),
    valueEncrypted: text('value_encrypted').notNull(),
    hint: text('hint').notNull().default(''),
    config: jsonb('config').notNull().default({}),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique('service_keys_user_service_unique').on(table.userId, table.service),
    index('service_keys_user_idx').on(table.userId),
    schemaVersionCheck('service_keys', table.schemaVersion),
    jsonbSizeCheck('service_keys', table.config, 'auxiliary'),
  ],
);
