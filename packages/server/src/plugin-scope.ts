import { pluginScopeState } from '@dockflow/client/db/schema';
import {
  assertReadableSchemaVersion,
  CURRENT_PAYLOAD_SCHEMA_VERSION,
} from '@dockflow/client/db/schema-version';
import {
  applyPluginScopeChange,
  EMPTY_PLUGIN_SCOPE_STATE,
  PLUGIN_ID_PATTERN,
  type PluginEnableScope,
  type PluginEnableState,
  type PluginScopeChange,
  type PluginScopeState,
  parsePluginScopeState,
  resolvePluginLoadOrder,
} from '@dockflow/lib/plugin';
import { TRPCError } from '@trpc/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { accountRoleFor } from './account-role-for';
import { availablePluginIds } from './available-plugin-ids';
import { canAdministerAccounts } from './can-administer-accounts';
import type { PluginDiagnostic } from './plugin-availability';
import { pluginCatalog } from './plugin-catalog';
import { pluginDiagnostics } from './plugin-diagnostics';
import { protectedProcedure, t } from './procedure';
import { reloadPluginsForInstallState } from './reload-plugins-for-install-state';
import { requireDb } from './require-db';
import { writeAuditAndOutbox } from './write-audit-and-outbox';

/**
 * Plugin enable scope and load order (Cordis plan decision D3,
 * issue #570), server-authoritative: the folder dictates
 * availability (`plugin-availability.ts`), the install scope is
 * the default every account starts from, and the account scope
 * overrides it per account. Both scopes enable, disable and
 * reorder; clearing an override inherits again. Install-scope
 * edits are owner/admin work (they set every account's default);
 * account-scope edits touch only the caller's own row. Every
 * procedure auto-projects to MCP with the same gates.
 */

const MAX_ORDER_ENTRIES = 512;

const scopeInput = z.enum(['install', 'account']);
const pluginIdInput = z.string().regex(PLUGIN_ID_PATTERN, 'invalid plugin id');

type Db = ReturnType<typeof requireDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

function scopeWhere(scope: PluginEnableScope, accountId: string) {
  return scope === 'install'
    ? and(eq(pluginScopeState.scope, 'install'), isNull(pluginScopeState.accountId))
    : and(eq(pluginScopeState.scope, 'account'), eq(pluginScopeState.accountId, accountId));
}

async function readScope(
  db: Db | Tx,
  scope: PluginEnableScope,
  accountId: string,
): Promise<PluginScopeState> {
  const [row] = await db
    .select({ data: pluginScopeState.data, schemaVersion: pluginScopeState.schemaVersion })
    .from(pluginScopeState)
    .where(scopeWhere(scope, accountId))
    .limit(1);
  if (!row) return { ...EMPTY_PLUGIN_SCOPE_STATE, enabled: {}, order: [] };
  assertReadableSchemaVersion('plugin_scope_state', row.schemaVersion);
  return parsePluginScopeState(row.data);
}

/** Persisted install-scope choices, for the server plugin loader. */
export async function readInstallPluginState(): Promise<PluginScopeState> {
  return readScope(requireDb(), 'install', '');
}

async function readEnableState(db: Db | Tx, accountId: string): Promise<PluginEnableState> {
  const [install, account] = await Promise.all([
    readScope(db, 'install', accountId),
    readScope(db, 'account', accountId),
  ]);
  return { install, account };
}

function presentState(
  state: PluginEnableState,
  canEditInstall: boolean,
  extraDiagnostics: readonly PluginDiagnostic[] = [],
) {
  const available = availablePluginIds();
  return {
    available,
    /** Manifest catalog for the available plugins, folder order. */
    plugins: pluginCatalog(),
    diagnostics: [...pluginDiagnostics(), ...extraDiagnostics],
    install: state.install,
    account: state.account,
    /** Effective enable/load order for this account. */
    resolved: resolvePluginLoadOrder(available, state),
    /** Install scope alone: the default every account starts from. */
    installResolved: resolvePluginLoadOrder(available, {
      install: state.install,
      account: EMPTY_PLUGIN_SCOPE_STATE,
    }),
    canEditInstall,
  };
}

async function requireScopeAccess(
  user: { id: string; email: string },
  scope: PluginEnableScope,
): Promise<boolean> {
  const canEditInstall = canAdministerAccounts(await accountRoleFor(user));
  if (scope === 'install' && !canEditInstall) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Install-level plugin defaults are managed by owner and admin accounts',
    });
  }
  return canEditInstall;
}

async function applyChange(
  user: { id: string; email: string },
  scope: PluginEnableScope,
  change: PluginScopeChange,
) {
  const canEditInstall = await requireScopeAccess(user, scope);
  const db = requireDb();
  const state = await db.transaction(async (tx) => {
    const current = await readScope(tx, scope, user.id);
    const next = applyPluginScopeChange(current, change);
    const updatedAt = new Date();
    const values = {
      scope,
      accountId: scope === 'install' ? null : user.id,
      data: next,
      schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
      updatedAt,
    };
    if (scope === 'install') {
      await tx
        .insert(pluginScopeState)
        .values(values)
        .onConflictDoUpdate({
          target: pluginScopeState.scope,
          targetWhere: sql`${pluginScopeState.scope} = 'install'`,
          set: { data: next, schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION, updatedAt },
        });
    } else {
      await tx
        .insert(pluginScopeState)
        .values(values)
        .onConflictDoUpdate({
          target: pluginScopeState.accountId,
          targetWhere: sql`${pluginScopeState.scope} = 'account'`,
          set: { data: next, schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION, updatedAt },
        });
    }
    await writeAuditAndOutbox(tx, {
      userId: user.id,
      actorType: 'user',
      actorId: user.id,
      action: `plugin.scope.${change.type}`,
      entityType: 'plugin_scope',
      entityId: scope,
      metadata:
        change.type === 'set-enabled'
          ? { scope, pluginId: change.pluginId, enabled: change.enabled }
          : change.type === 'set-order'
            ? { scope, order: next.order }
            : change.type === 'move'
              ? { scope, pluginId: change.pluginId, toIndex: change.toIndex, order: next.order }
              : { scope },
      topic: `plugin.scope.${change.type}`,
      payload: { scope, accountId: scope === 'account' ? user.id : null },
    });
    return readEnableState(tx, user.id);
  });
  // Install-scope edits re-compose the server loader now, so the
  // returned catalog/diagnostics already show the entry running,
  // disposed, or failed — never a silent restart-later promise.
  const reloadDiagnostic =
    scope === 'install' ? await reloadPluginsForInstallState(state.install) : null;
  return presentState(state, canEditInstall, reloadDiagnostic ? [reloadDiagnostic] : []);
}

export const pluginsRouter = t.router({
  state: protectedProcedure.query(async ({ ctx }) => {
    const canEditInstall = canAdministerAccounts(await accountRoleFor(ctx.session.user));
    const state = await readEnableState(requireDb(), ctx.session.user.id);
    return presentState(state, canEditInstall);
  }),

  setEnabled: protectedProcedure
    .input(
      z.object({
        scope: scopeInput,
        pluginId: pluginIdInput,
        /** Null clears the override so the scope inherits again. */
        enabled: z.boolean().nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      applyChange(ctx.session.user, input.scope, {
        type: 'set-enabled',
        pluginId: input.pluginId,
        enabled: input.enabled,
      }),
    ),

  setOrder: protectedProcedure
    .input(
      z.object({
        scope: scopeInput,
        order: z.array(pluginIdInput).max(MAX_ORDER_ENTRIES),
      }),
    )
    .mutation(({ ctx, input }) =>
      applyChange(ctx.session.user, input.scope, { type: 'set-order', order: input.order }),
    ),

  move: protectedProcedure
    .input(
      z.object({
        scope: scopeInput,
        pluginId: pluginIdInput,
        /** Clamped to the scope's placed order; inserts when unplaced. */
        toIndex: z.number().int().min(0).max(MAX_ORDER_ENTRIES),
      }),
    )
    .mutation(({ ctx, input }) =>
      applyChange(ctx.session.user, input.scope, {
        type: 'move',
        pluginId: input.pluginId,
        toIndex: input.toIndex,
      }),
    ),

  reset: protectedProcedure
    .input(z.object({ scope: scopeInput }))
    .mutation(({ ctx, input }) => applyChange(ctx.session.user, input.scope, { type: 'reset' })),
});
