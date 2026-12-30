import { index, jsonb, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from './auth-schema';
import { jsonbSizeCheck } from './jsonb-size-check';
import { appSchema } from './namespaces';
import { schemaVersionCheck, schemaVersionColumn } from './schema-version';
import { uuidv7ExpandColumn } from './uuidv7';
import { workspaceIdColumn } from './workspace-id-column';

/**
 * Document-panel state, per user + file. One row per (user, file_key):
 * the editor mode, the WYSIWYG Tiptap JSON (`content`), the source text
 * for typst/latex/markdown modes (`sourceText`), and page setup +
 * comments (`settings`). The workspace file itself stays the portable
 * copy (autosaved alongside); this row is what lets an untitled/uploaded
 * document and its comments/page setup survive across devices.
 *
 * Kept in its own module like pdf-schema.ts; `packages/server/src/db/schema.ts`
 * re-exports it (see /tmp/document-integration.md) so drizzle-kit picks
 * the table up for migrations.
 *
 * `fileKey` = `path:<project-relative path>` | `url:<sha256>` |
 * `untitled:<id>` (see `documentFileKey` in packages/client/src/lib/document.ts).
 */
export const documentStates = appSchema.table(
  'document_states',
  {
    id: serial('id').primaryKey(),
    uuidId: uuidv7ExpandColumn(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    workspaceId: workspaceIdColumn(),
    fileKey: text('file_key').notNull(),
    title: text('title').notNull().default(''),
    /** 'wysiwyg' | 'typst' | 'latex' | 'markdown' | 'pdf' */
    mode: text('mode').notNull().default('wysiwyg'),
    /** Tiptap JSON document, or null in source/pdf modes. */
    content: jsonb('content'),
    /** Source text for typst/latex/markdown modes. */
    sourceText: text('source_text'),
    /** { pageSetup, comments } — see DocumentStateData. */
    settings: jsonb('settings').notNull().default({}),
    schemaVersion: schemaVersionColumn(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('document_states_uuid_id_idx').on(table.uuidId),
    index('document_states_workspace_idx').on(table.workspaceId, table.userId),
    uniqueIndex('document_states_user_file_idx').on(table.userId, table.fileKey),
    // (user, updated_at, id) desc: the keyset page order (§22).
    index('document_states_user_idx').on(table.userId, table.updatedAt.desc(), table.id.desc()),
    schemaVersionCheck('document_states', table.schemaVersion),
    jsonbSizeCheck('document_states', table.content, 'document'),
    jsonbSizeCheck('document_states', table.settings, 'metadata'),
  ],
);
