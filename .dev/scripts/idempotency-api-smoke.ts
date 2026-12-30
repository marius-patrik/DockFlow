/**
 * Idempotency through the real API surfaces (issue #323): tRPC
 * protected mutations (`Idempotency-Key` context) and MCP tool
 * calls (`_idempotencyKey`) against real Postgres — first call
 * executes and stores, identical replay returns the stored result
 * without re-executing, key reuse for a different request
 * conflicts, an expired claim executes fresh, a failed execution
 * releases its claim, keys on reads/secret tools refuse, and every
 * stored claim is scoped to the actor's personal workspace. The
 * tRPC router here is a counting stand-in mutation; the middleware,
 * store and MCP call path are the production ones.
 *
 * Run: DATABASE_URL=postgres://… bun run .dev/scripts/idempotency-api-smoke.ts
 */
import { and, eq, sql } from 'drizzle-orm';
import { user } from '../../packages/server/src/db/auth-schema';
import { idempotencyKeys } from '../../packages/server/src/db/idempotency-schema';
import { getDb } from '../../packages/server/src/db/index';
import { callDockflowTool } from '../../packages/server/src/mcp/call-tool';
import { protectedProcedure, t } from '../../packages/server/src/procedure';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

if (!process.env.DATABASE_URL) {
  console.error('FAIL  DATABASE_URL is required for the idempotency API suite');
  process.exit(1);
}
const db = getDb();
if (!db) {
  console.error('FAIL  getDb() returned null with DATABASE_URL set');
  process.exit(1);
}
// Non-null alias: control-flow narrowing does not reach the
// expireKey closure below.
const database = db;

const suffix = `${process.pid}-${Date.now().toString(36)}`;
const userId = `idem-api-${suffix}`;
const session = { user: { id: userId } };

let executions = 0;
const router = t.router({
  notes: t.router({
    create: protectedProcedure
      .input((raw: unknown) => raw as { title: string })
      .mutation(async ({ input }) => {
        executions += 1;
        if (input.title === 'boom') throw new Error('execution failed on purpose');
        return { id: `note-${executions}`, title: input.title };
      }),
  }),
  ui: t.router({
    openPanel: protectedProcedure
      .input((raw: unknown) => raw as { panelId: string })
      .mutation(async ({ input }) => ({ queued: true, commandId: 'from-trpc', ...input })),
  }),
});
const caller = (idempotencyKey: string) =>
  router.createCaller({
    session,
    headers: new Headers(),
    idempotencyKey,
  } as Parameters<typeof router.createCaller>[0]);
const mcpCtx = { session, headers: new Headers() } as Parameters<typeof callDockflowTool>[0];
type McpResult = Awaited<ReturnType<typeof callDockflowTool>>;
const resultOf = (call: McpResult): unknown => (call.ok ? call.result : undefined);
const errorOf = (call: McpResult): string => (!call.ok && 'error' in call ? call.error : '');
const commandIdOf = (call: McpResult): string | undefined =>
  (resultOf(call) as { commandId?: string } | undefined)?.commandId;

async function expireKey(key: string) {
  const now = Date.now();
  await database
    .update(idempotencyKeys)
    .set({
      createdAt: new Date(now - 48 * 60 * 60 * 1000),
      expiresAt: new Date(now - 60 * 60 * 1000),
    })
    .where(and(eq(idempotencyKeys.actorId, userId), eq(idempotencyKeys.key, key)));
}

try {
  await db.insert(user).values({
    id: userId,
    name: 'Idempotency API',
    email: `${userId}@test.invalid`,
    emailVerified: true,
  });

  // --- tRPC: execute, replay, conflict --------------------------------
  const first = await caller(`trpc-${suffix}`).notes.create({ title: 'hello' });
  const replay = await caller(`trpc-${suffix}`).notes.create({ title: 'hello' });
  check(
    'tRPC first call executes and identical replay returns the stored result',
    first.id === 'note-1' && replay.id === 'note-1' && executions === 1,
    JSON.stringify({ first, replay, executions }),
  );
  const conflict = await caller(`trpc-${suffix}`)
    .notes.create({ title: 'different' })
    .then(
      () => 'executed',
      (error: Error) => error.message,
    );
  check(
    'tRPC key reuse for a different request conflicts without executing',
    conflict.includes('idempotency conflict') && executions === 1,
    conflict,
  );

  // --- tRPC: expiry takes the claim over ------------------------------
  await expireKey(`trpc-${suffix}`);
  const afterExpiry = await caller(`trpc-${suffix}`).notes.create({ title: 'different' });
  check(
    'tRPC expired key executes fresh for a new request',
    afterExpiry.id === 'note-2' && afterExpiry.title === 'different' && executions === 2,
    JSON.stringify(afterExpiry),
  );

  // --- tRPC: failed execution releases the claim ----------------------
  const failed = await caller(`fail-${suffix}`)
    .notes.create({ title: 'boom' })
    .then(
      () => 'executed',
      (error: Error) => error.message,
    );
  const retried = await caller(`fail-${suffix}`).notes.create({ title: 'recovered' });
  check(
    'tRPC failed execution releases the claim so the key retries',
    failed.includes('execution failed on purpose') && retried.title === 'recovered',
    JSON.stringify({ failed, retried }),
  );

  // --- MCP: execute, replay, conflict, expiry -------------------------
  const mcpFirst = await callDockflowTool(mcpCtx, 'dockflow_ui_open_panel', {
    panelId: 'files',
    _idempotencyKey: `mcp-${suffix}`,
  });
  const mcpReplay = await callDockflowTool(mcpCtx, 'dockflow_ui_open_panel', {
    panelId: 'files',
    _idempotencyKey: `mcp-${suffix}`,
  });
  const firstCommand = commandIdOf(mcpFirst);
  const replayCommand = commandIdOf(mcpReplay);
  check(
    'MCP first call executes and identical replay returns the stored result',
    mcpFirst.ok && mcpReplay.ok && Boolean(firstCommand) && firstCommand === replayCommand,
    JSON.stringify({ firstCommand, replayCommand }),
  );
  const mcpConflict = await callDockflowTool(mcpCtx, 'dockflow_ui_open_panel', {
    panelId: 'git',
    _idempotencyKey: `mcp-${suffix}`,
  });
  check(
    'MCP key reuse for a different request conflicts',
    !mcpConflict.ok && errorOf(mcpConflict).includes('idempotency conflict'),
    JSON.stringify(mcpConflict),
  );
  await expireKey(`mcp-${suffix}`);
  const mcpAfterExpiry = await callDockflowTool(mcpCtx, 'dockflow_ui_open_panel', {
    panelId: 'git',
    _idempotencyKey: `mcp-${suffix}`,
  });
  const expiryCommand = commandIdOf(mcpAfterExpiry);
  check(
    'MCP expired key executes fresh for a new request',
    mcpAfterExpiry.ok && Boolean(expiryCommand) && expiryCommand !== firstCommand,
    JSON.stringify(mcpAfterExpiry),
  );

  // --- Cross-transport: one (account, key) store ----------------------
  const crossFirst = await caller(`cross-${suffix}`).ui.openPanel({ panelId: 'files' });
  const crossReplay = await callDockflowTool(mcpCtx, 'dockflow_ui_open_panel', {
    panelId: 'files',
    _idempotencyKey: `cross-${suffix}`,
  });
  check(
    'MCP replay returns the result stored by the tRPC call with the same key',
    crossFirst.commandId === 'from-trpc' &&
      crossReplay.ok &&
      commandIdOf(crossReplay) === 'from-trpc',
    JSON.stringify(crossReplay),
  );

  // --- Workspace scoping: claims land in the personal workspace -------
  const scopedRows = await db
    .select({ workspaceId: idempotencyKeys.workspaceId, key: idempotencyKeys.key })
    .from(idempotencyKeys)
    .where(eq(idempotencyKeys.actorId, userId));
  const personalRows = await db.execute<{ id: string }>(
    sql`select id from workspaces where owner_id = ${userId} and kind = 'personal' and deleted_at is null`,
  );
  check(
    'every stored claim is scoped to the actor personal workspace',
    scopedRows.length > 0 &&
      personalRows.rows.length === 1 &&
      scopedRows.every((row) => row.workspaceId === personalRows.rows[0]?.id),
    JSON.stringify({ scopedRows, personal: personalRows.rows }),
  );

  // --- Refusals: read tool, secret tool, blank key --------------------
  const readRefusal = await callDockflowTool(mcpCtx, 'dockflow_ui_list_panels', {
    _idempotencyKey: `read-${suffix}`,
  });
  check(
    'MCP key on a read tool refuses',
    !readRefusal.ok && errorOf(readRefusal).includes('only accepted on mutations'),
    JSON.stringify(readRefusal),
  );
  const secretRefusal = await callDockflowTool(mcpCtx, 'dockflow_keychain_shares_redeem', {
    token: 'x'.repeat(40),
    _idempotencyKey: `secret-${suffix}`,
  });
  check(
    'MCP key on a secret-bearing tool refuses',
    !secretRefusal.ok && errorOf(secretRefusal).includes('never stored for replay'),
    JSON.stringify(secretRefusal),
  );
  const blankRefusal = await callDockflowTool(mcpCtx, 'dockflow_ui_open_panel', {
    panelId: 'files',
    _idempotencyKey: '   ',
  });
  check(
    'MCP blank key refuses',
    !blankRefusal.ok && errorOf(blankRefusal).includes('non-empty string'),
    JSON.stringify(blankRefusal),
  );
} finally {
  await db
    .delete(idempotencyKeys)
    .where(eq(idempotencyKeys.actorId, userId))
    .catch(() => undefined);
  await db
    .delete(user)
    .where(eq(user.id, userId))
    .catch(() => undefined);
}

if (failures > 0) {
  console.error(`idempotency-api-smoke: ${failures} failure(s)`);
  process.exit(1);
}
console.log('idempotency-api-smoke: all checks passed');
process.exit(0);
