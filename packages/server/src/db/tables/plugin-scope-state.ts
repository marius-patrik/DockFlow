import { sql } from 'drizzle-orm';
import { check, jsonb, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from '../auth-schema';
import { jsonbSizeCheck } from '../jsonb-size-check';
import { appSchema } from '../namespaces';
import { schemaVersionCheck, schemaVersionColumn } from '../schema-version';
import { uuidv7PrimaryKey } from '../uuidv7';

/**
 * Plugin enable scope state (Cordis plan decision D3, issue #570):
 * one row for the install scope (`account_id` null, the default
 * every account starts from) and one row per account scope
 * (overrides on top of the install default). `data` is the sparse
 * scope state from `@dockflow/lib/plugin` — explicit enable
 * overrides plus load-order placement — stored as opaque jsonb so
 * the model can evolve without migrations; the server parses it
 * through `parsePluginScopeState` on every read. Availability is
 * not stored here: the plugin folder dictates it, and ids naming
 * absent folders stay in `data` so re-adding a folder restores
 * its stored choice.
 */
export const pluginScopeState = appSchema.table(
  'plugin_scope_state',
  {
    id: uuidv7PrimaryKey(),
    scope: text('scope').notNull(),
    accountId: text('account_id').references(() => user.id, { onDelete: 'cascade' }),
    data: jsonb('data').notNull(),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('plugin_scope_state_install_idx')
      .on(table.scope)
      .where(sql`${table.scope} = 'install'`),
    uniqueIndex('plugin_scope_state_account_idx')
      .on(table.accountId)
      .where(sql`${table.scope} = 'account'`),
    check('plugin_scope_state_scope', sql`${table.scope} in ('install', 'account')`),
    check(
      'plugin_scope_state_account_presence',
      sql`(${table.scope} = 'install') = (${table.accountId} is null)`,
    ),
    schemaVersionCheck('plugin_scope_state', table.schemaVersion),
    jsonbSizeCheck('plugin_scope_state', table.data, 'auxiliary'),
  ],
);

export type PluginScopeStateRow = typeof pluginScopeState.$inferSelect;
