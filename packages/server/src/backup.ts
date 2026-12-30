import { keychainItems, keychainVaults } from '@dockflow/client/db/keychain-schema';
import {
  agentMessages,
  blenderScenes,
  cadDesigns,
  conversations,
  diagrams,
  illustratorDocuments,
  layouts,
  presentations,
  sheetWorkbooks,
  userSettings,
} from '@dockflow/client/db/schema';
import { CURRENT_PAYLOAD_SCHEMA_VERSION } from '@dockflow/client/db/schema-version';
import { eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { ensureConversationParticipant } from './conversation-participants';
import { batchedInsert } from './db/batched-insert';
import { stagedBulkInsert } from './db/staged-bulk-insert';
import { protectedProcedure, requireDb, t } from './procedure';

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
    const [settings] = await db
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1);
    const [layout] = await db.select().from(layouts).where(eq(layouts.userId, userId)).limit(1);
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
      settings: settings ? (settings.data as Record<string, unknown>) : null,
      layout: layout ? (layout.data as Record<string, unknown>) : null,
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
      (server.layout ? 1 : 0);
    return { server, count };
  }),

  importWorkspace: protectedProcedure.input(importInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const userId = ctx.session.user.id;
    let restored = 0;
    // Write scaling (§19): the account's staging threshold decides
    // when a bulk restore stages through an unlogged temp table.
    const [settingsRow] = await db
      .select({ data: userSettings.data })
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1);
    const stagingThresholdRaw = (settingsRow?.data as Record<string, unknown> | undefined)?.[
      'database.bulkImportStagingThreshold'
    ];
    const stagingThreshold =
      typeof stagingThresholdRaw === 'number' &&
      Number.isInteger(stagingThresholdRaw) &&
      stagingThresholdRaw >= 1
        ? stagingThresholdRaw
        : undefined;
    if (input.settings) {
      await db
        .insert(userSettings)
        .values({
          userId,
          data: input.settings,
          schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: userSettings.userId,
          set: {
            data: input.settings,
            schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
            updatedAt: new Date(),
            // §10: a restore is an update; bump the version so
            // writers based on the pre-restore row conflict.
            version: sql`${userSettings.version} + 1`,
          },
        });
      restored += 1;
    }
    if (input.layout) {
      await db
        .insert(layouts)
        .values({
          userId,
          data: input.layout,
          schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: layouts.userId,
          set: {
            data: input.layout,
            schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
            updatedAt: new Date(),
            // §10: a restore is an update; bump the version so
            // writers based on the pre-restore row conflict.
            version: sql`${layouts.version} + 1`,
          },
        });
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
          threshold: stagingThreshold,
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
      if (messages.length > 0) {
        await db.insert(agentMessages).values(
          messages.map((message, index) => ({
            conversationId: row.id,
            seq: index + 1,
            role: message.role,
            parts: message.parts as never,
          })),
        );
      }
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
