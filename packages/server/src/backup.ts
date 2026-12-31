import { asc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { ensureConversationParticipant } from './conversation-participants';
import { batchedInsert } from './db/batched-insert';
import { keychainItems, keychainVaults } from './db/keychain-schema';
import {
  agentMessages,
  blenderScenes,
  cadDesigns,
  conversations,
  DEFAULT_LAYOUT_NAME,
  diagrams,
  illustratorDocuments,
  layouts,
  presentations,
  sheetWorkbooks,
} from './db/schema';
import { stagedBulkInsert } from './db/staged-bulk-insert';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { readUserSettingValues } from './settings-rows/read-user-setting-values';
import { readUserSettings } from './settings-rows/read-user-settings';
import { writeUserSettings } from './settings-rows/write-user-settings';
import { upsertNamedLayout } from './upsert-named-layout';

/**
 * Workspace backup (UX §12): one-click export of the account's
 * server data in the same file as the local backup, and verified
 * restore back. Keychain rows travel only as their encrypted
 * envelopes (zero-knowledge preserved); credential-bearing tables
 * (DB connections, SSH hosts) are excluded by design. Restore
 * inserts copies for list-shaped data, upserts settings/layout,
 * and restores the vault only when none exists yet.
 */
const record = z.record(z.string().max(200), z.unknown());
const rows = z.array(record).max(2000);

const importInput = z.object({
  settings: record.nullable().optional(),
  layout: record.nullable().optional(),
  layouts: z
    .array(z.object({ name: z.string().trim().min(1).max(120), state: record }))
    .max(200)
    .optional(),
  diagrams: rows.optional(),
  presentations: rows.optional(),
  sheetWorkbooks: rows.optional(),
  illustratorDocuments: rows.optional(),
  cadDesigns: rows.optional(),
  blenderScenes: rows.optional(),
  conversations: z
    .array(
      z.object({
        title: z.string().max(500).optional(),
        model: z.string().max(200).nullable().optional(),
        kind: z.string().max(50).optional(),
        agentId: z.string().max(100).nullable().optional(),
        messages: z
          .array(z.object({ role: z.string().max(50), parts: z.unknown() }))
          .max(5000)
          .optional(),
      }),
    )
    .max(500)
    .optional(),
  keychain: z.object({ vault: record.nullable(), items: rows }).nullable().optional(),
});

function stripRow(row: Record<string, unknown>): Record<string, unknown> {
  const { userId: _userId, ...rest } = row;
  return JSON.parse(JSON.stringify(rest)) as Record<string, unknown>;
}

export const backupRouter = t.router({
  exportWorkspace: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const userId = ctx.session.user.id;
    const settings = await readUserSettings(db, userId);
    const layoutRows = await db
      .select({ name: layouts.name, state: layouts.state })
      .from(layouts)
      .where(eq(layouts.userId, userId))
      .orderBy(asc(layouts.name));
    const layout =
      layoutRows.find((row) => row.name.toLowerCase() === DEFAULT_LAYOUT_NAME.toLowerCase()) ??
      null;
    const own = async <T extends Record<string, unknown>>(tableRows: T[]) =>
      tableRows.map((row) => stripRow(row));
    const conversationRows = await db
      .select()
      .from(conversations)
      .where(eq(conversations.userId, userId));
    const messageRows =
      conversationRows.length > 0
        ? await db
            .select()
            .from(agentMessages)
            .where(
              inArray(
                agentMessages.conversationId,
                conversationRows.map((row) => row.id),
              ),
            )
        : [];
    const [vault] = await db
      .select()
      .from(keychainVaults)
      .where(eq(keychainVaults.userId, userId))
      .limit(1);
    const items = vault
      ? await db.select().from(keychainItems).where(eq(keychainItems.userId, userId))
      : [];
    const server = {
      settings: settings ? settings.data : null,
      layout: layout ? (layout.state as Record<string, unknown>) : null,
      layouts: layoutRows.map((row) => ({
        name: row.name,
        state: row.state as Record<string, unknown>,
      })),
      diagrams: await own(await db.select().from(diagrams).where(eq(diagrams.userId, userId))),
      presentations: await own(
        await db.select().from(presentations).where(eq(presentations.userId, userId)),
      ),
      sheetWorkbooks: await own(
        await db.select().from(sheetWorkbooks).where(eq(sheetWorkbooks.userId, userId)),
      ),
      illustratorDocuments: await own(
        await db.select().from(illustratorDocuments).where(eq(illustratorDocuments.userId, userId)),
      ),
      cadDesigns: await own(
        await db.select().from(cadDesigns).where(eq(cadDesigns.userId, userId)),
      ),
      blenderScenes: await own(
        await db.select().from(blenderScenes).where(eq(blenderScenes.userId, userId)),
      ),
      conversations: conversationRows.map((row) => ({
        title: row.title,
        model: row.model,
        kind: row.kind,
        agentId: row.agentId,
        messages: messageRows
          .filter((message) => message.conversationId === row.id)
          .map((message) => ({ role: message.role, parts: message.parts })),
      })),
      keychain: vault
        ? { vault: stripRow(vault as Record<string, unknown>), items: await own(items) }
        : null,
    };
    const count =
      server.diagrams.length +
      server.presentations.length +
      server.sheetWorkbooks.length +
      server.illustratorDocuments.length +
      server.cadDesigns.length +
      server.blenderScenes.length +
      server.conversations.length +
      (server.keychain?.items.length ?? 0) +
      (server.settings ? 1 : 0) +
      server.layouts.length;
    return { server, count };
  }),

  importWorkspace: protectedProcedure.input(importInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const userId = ctx.session.user.id;
    let restored = 0;
    // Write scaling (§19): the account's staging threshold decides
    // when a bulk restore stages through an unlogged temp table.
    const stagingSettings = await readUserSettingValues(db, userId, [
      'database.bulkImportStagingThreshold',
    ]);
    const stagingThresholdRaw = stagingSettings['database.bulkImportStagingThreshold'];
    const stagingThreshold =
      typeof stagingThresholdRaw === 'number' &&
      Number.isInteger(stagingThresholdRaw) &&
      stagingThresholdRaw >= 1
        ? stagingThresholdRaw
        : undefined;
    if (input.settings) {
      // Per-key diff write; the sentinel version bumps so writers
      // based on the pre-restore settings conflict (§10). Restore
      // names no base, so it keeps last-write semantics and the
      // conflict-as-data result is always null here; a conflict
      // surfacing anyway fails the restore instead of counting a
      // settings record that was never written.
      const restoredSettings = await writeUserSettings(db, userId, input.settings);
      if (restoredSettings.conflict) {
        throw new Error('Backup settings restore conflicted with the stored settings');
      }
      restored += 1;
    }
    if (input.layouts && input.layouts.length > 0) {
      for (const named of input.layouts) {
        await upsertNamedLayout(db, userId, named.name, named.state);
        restored += 1;
      }
    } else if (input.layout) {
      await upsertNamedLayout(db, userId, DEFAULT_LAYOUT_NAME, input.layout);
      restored += 1;
    }
    const insertNamed = async (
      tableName: string,
      table:
        | typeof diagrams
        | typeof presentations
        | typeof sheetWorkbooks
        | typeof illustratorDocuments
        | typeof cadDesigns
        | typeof blenderScenes,
      list: Record<string, unknown>[] | undefined,
      payloadKey: string,
    ) => {
      const values = (list ?? [])
        .filter((row) => row[payloadKey] !== undefined)
        .map((row) => ({
          userId,
          name: typeof row.name === 'string' ? row.name : 'Restored',
          [payloadKey]: row[payloadKey],
        }));
      // Write scaling (§19): at/above the account threshold the
      // restore stages through an unlogged temp table and lands
      // with one INSERT … SELECT; below it, chunked multi-row
      // insert with backpressure.
      restored += await stagedBulkInsert(
        db as never,
        {
          table: tableName,
          columns: ['user_id', 'name', payloadKey],
          rows: values.map((value) => ({
            user_id: value.userId,
            name: value.name,
            [payloadKey]: value[payloadKey as keyof typeof value],
          })),
          ...(stagingThreshold === undefined ? {} : { threshold: stagingThreshold }),
        },
        () => batchedInsert(db, table, values as never[]),
      );
    };
    await insertNamed('diagrams', diagrams, input.diagrams, 'code');
    await insertNamed('presentations', presentations, input.presentations, 'deck');
    await insertNamed('sheet_workbooks', sheetWorkbooks, input.sheetWorkbooks, 'workbook');
    await insertNamed(
      'illustrator_documents',
      illustratorDocuments,
      input.illustratorDocuments,
      'document',
    );
    await insertNamed('cad_designs', cadDesigns, input.cadDesigns, 'document');
    await insertNamed('blender_scenes', blenderScenes, input.blenderScenes, 'document');
    for (const conversation of input.conversations ?? []) {
      if (conversation.kind === 'assistant' || conversation.kind === 'percy') continue;
      const messages = conversation.messages ?? [];
      const [row] = await db
        .insert(conversations)
        .values({
          userId,
          title: conversation.title ?? '',
          model: conversation.model ?? null,
          kind: conversation.kind === 'acp' ? 'acp' : 'chat',
          agentId: conversation.agentId ?? null,
          lastSeq: messages.length,
          lastReadSeq: messages.length,
        })
        .returning();
      if (!row) continue;
      await ensureConversationParticipant(db, {
        conversationId: row.id,
        userId,
        workspaceId: row.workspaceId,
        role: 'owner',
        lastReadSeq: messages.length,
      });
      await batchedInsert(
        db,
        agentMessages,
        messages.map((message, index) => ({
          conversationId: row.id,
          senderId: userId,
          seq: index + 1,
          role: message.role,
          parts: message.parts as never,
        })),
      );
      restored += 1;
    }
    if (input.keychain?.vault) {
      const [existing] = await db
        .select({ id: keychainVaults.id })
        .from(keychainVaults)
        .where(eq(keychainVaults.userId, userId))
        .limit(1);
      if (!existing) {
        const vault = input.keychain.vault;
        await db.insert(keychainVaults).values({
          id: String(vault.id),
          userId,
          kdfSalt: String(vault.kdfSalt),
          kdfParams: vault.kdfParams as never,
          wrappedKey: String(vault.wrappedKey),
          recoverySalt: String(vault.recoverySalt),
          recoveryWrappedKey: String(vault.recoveryWrappedKey),
        });
        restored += await batchedInsert(
          db,
          keychainItems,
          input.keychain.items.map((item) => ({
            id: String(item.id),
            vaultId: String(vault.id),
            userId,
            type: String(item.type ?? 'login'),
            title: String(item.title ?? ''),
            username: String(item.username ?? ''),
            urls: (item.urls ?? []) as never,
            folder: String(item.folder ?? ''),
            tags: (item.tags ?? []) as never,
            favourite: item.favourite === true,
            encryptedPayload: String(item.encryptedPayload),
          })),
        );
        restored += 1;
      }
    }
    return { restored };
  }),
});
