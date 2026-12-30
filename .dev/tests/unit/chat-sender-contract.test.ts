import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { getTableColumns } from 'drizzle-orm';
import { agentMessages } from '../../../packages/client/src/db/tables/agent-messages';
import { isUuidv7 } from '../../../packages/client/src/lib/is-uuidv7';
import { uuidv7 } from '../../../packages/client/src/lib/uuidv7';
import { chatSenderContractSql } from '../../../packages/server/src/db/chat-sender-contract-sql';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * Chat sender identity contract (database.md §12): UUIDv7 message PK,
 * server-set `sender_id`, client-minted UUIDv7 `client_id` with the
 * partial UNIQUE(sender_id, client_id) idempotent-send guarantee, and
 * the append path checking duplicates before allocating a seq so a
 * retry keeps the per-conversation sequence gapless.
 */
describe('chat sender contract (§12)', () => {
  test('schema: UUIDv7 PK, NOT NULL sender, no expand column left', () => {
    const columns = getTableColumns(agentMessages);
    expect(Object.keys(columns)).toEqual([
      'id',
      'conversationId',
      'workspaceId',
      'senderId',
      'seq',
      'clientId',
      'role',
      'parts',
      'schemaVersion',
      'createdAt',
    ]);
    expect(columns.id.columnType).toBe('PgUUID');
    expect(columns.id.primary).toBe(true);
    expect(isUuidv7(String(columns.id.defaultFn?.()))).toBe(true);
    expect(columns.senderId.notNull).toBe(true);
  });

  test('client send ids are UUIDv7 and validate as such', () => {
    const clientId = uuidv7();
    expect(isUuidv7(clientId)).toBe(true);
    expect(isUuidv7('01900000-0000-7000-8000-000000000001')).toBe(true);
    expect(isUuidv7(crypto.randomUUID())).toBe(false);
  });

  test('migration 0039 carries the contract SQL verbatim, backfill first', () => {
    const migration = readFileSync(
      path.resolve(
        import.meta.dir,
        '../../../packages/server/src/db/migrations/0050_chat_sender_uuidv7_contract.sql',
      ),
      'utf8',
    );
    const statements = migration
      .split(/--> statement-breakpoint|;/)
      .map((s) =>
        s
          .split('\n')
          .filter((line) => !line.trim().startsWith('--'))
          .join('\n')
          .trim(),
      )
      .filter((s) => s.length > 0);
    expect(statements).toEqual(chatSenderContractSql());
    const joined = statements.join('\n');
    // Sender backfill precedes NOT NULL and the PK swap.
    expect(joined.indexOf('SET "sender_id" = c."user_id"')).toBeLessThan(
      joined.indexOf('ALTER COLUMN "sender_id" SET NOT NULL'),
    );
    expect(joined.indexOf('WHERE "uuid_id" IS NULL')).toBeLessThan(
      joined.indexOf('RENAME COLUMN "uuid_id" TO "id"'),
    );
    expect(statements).toContain(
      'CREATE UNIQUE INDEX "chat_messages_sender_client_idx" ON "chat_messages" ("sender_id", "client_id") WHERE "chat_messages"."client_id" is not null',
    );
  });

  test('append checks the duplicate before allocating a seq', () => {
    const source = readFileSync(
      path.resolve(import.meta.dir, '../../../packages/server/src/agent/message-procedures.ts'),
      'utf8',
    );
    const lines = source.split('\n').map((line) => line.trim());
    const duplicateCheck = lines.findIndex((line) =>
      line.includes('eq(agentMessages.clientId, input.clientId)'),
    );
    const allocate = lines.findIndex((line) =>
      line.includes('allocateAgentSeq(tx, input.conversationId)'),
    );
    expect(duplicateCheck).toBeGreaterThanOrEqual(0);
    expect(allocate).toBeGreaterThan(duplicateCheck);
    // Sender comes from the session, never from client input.
    expect(tsStructure(source).memberChains).toContain('ctx.session.user.id');
  });

  test('every client append site mints a clientId', () => {
    const sites = [
      'packages/client/src/components/agent/agent-view.tsx',
      'packages/client/src/components/agent/acp-view/part-02.tsx',
      'packages/client/src/components/agent/assistant-view.tsx',
    ];
    for (const site of sites) {
      const source = readFileSync(path.resolve(import.meta.dir, '../../../', site), 'utf8');
      const appends = source.split('messages.append.mutate').length - 1;
      const mints = source.split('clientId: uuidv7()').length - 1;
      expect(mints).toBe(appends);
      expect(appends).toBeGreaterThan(0);
    }
  });
});
