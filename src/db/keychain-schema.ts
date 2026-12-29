import { boolean, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { jsonbGinIndex } from './jsonb-gin-index';
import { jsonbSizeCheck } from './jsonb-size-check';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';

/**
 * Keychain (password manager) tables.
 *
 * Zero-knowledge storage: the server holds only ciphertext. The vault key
 * is wrapped client-side under an Argon2id-derived KEK (and a recovery
 * key); item payloads are XChaCha20-Poly1305 ciphertext. Plaintext
 * metadata (title/username/urls/folder/tags/favourite/type) exists so the
 * list can be searched/grouped without unlocking — a DB leak reveals
 * which accounts exist, never their secrets. See `lib/keychain-crypto.ts`.
 *
 * Ids are client-generated UUIDs: item ids are bound into the AEAD AAD
 * before the row exists, and imports keep stable ids.
 */
export const keychainVaults = pgTable(
  'keychain_vaults',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** base64 Argon2id salt. */
    kdfSalt: text('kdf_salt').notNull(),
    /** { algorithm, t, m, p, dkLen, version } — see KdfParams. */
    kdfParams: jsonb('kdf_params').notNull(),
    /** base64(nonce || wrapped vault key) under the password KEK. */
    wrappedKey: text('wrapped_key').notNull(),
    /** base64 HKDF salt for the recovery key. */
    recoverySalt: text('recovery_salt').notNull(),
    /** base64(nonce || wrapped vault key) under the recovery-derived key. */
    recoveryWrappedKey: text('recovery_wrapped_key').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    schemaVersionCheck('keychain_vaults', table.schemaVersion),
    jsonbSizeCheck('keychain_vaults', table.kdfParams, 'auxiliary'),
  ],
);

export const keychainItems = pgTable(
  'keychain_items',
  {
    id: text('id').primaryKey(),
    vaultId: text('vault_id')
      .notNull()
      .references(() => keychainVaults.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** login | passkey | otp | card | identity | note | key */
    type: text('type').notNull(),
    title: text('title').notNull().default(''),
    username: text('username').notNull().default(''),
    urls: jsonb('urls').notNull().default([]),
    folder: text('folder').notNull().default(''),
    tags: jsonb('tags').notNull().default([]),
    favourite: boolean('favourite').notNull().default(false),
    /** base64(nonce || XChaCha20-Poly1305(vaultKey, JSON payload)). */
    encryptedPayload: text('encrypted_payload').notNull(),
    trashedAt: timestamp('trashed_at', { withTimezone: true }),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('keychain_items_user_idx').on(table.userId),
    index('keychain_items_vault_idx').on(table.vaultId),
    schemaVersionCheck('keychain_items', table.schemaVersion),
    jsonbSizeCheck('keychain_items', table.urls, 'auxiliary'),
    jsonbGinIndex('keychain_items', table.urls),
    jsonbSizeCheck('keychain_items', table.tags, 'auxiliary'),
    jsonbGinIndex('keychain_items', table.tags),
  ],
);
