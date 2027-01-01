import { launchPickerEntries } from '@dockflow/client/lib/launch-picker-entries';
import { parseLaunchFile } from '@dockflow/client/lib/parse-launch-file';
import { resolveLaunch } from '@dockflow/client/lib/resolve-launch';
import { planExtensionColors } from '@dockflow/client/lib/vscode-extension-colors';
import {
  clearIgnoredExtensionUpdate,
  ignoreExtensionUpdate,
  planExtensionUpdates,
} from '@dockflow/client/lib/vscode-extension-updates';
import { resolveTokenStyle } from '@dockflow/client/lib/vscode-textmate-scopes';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { auditLightModernSurfaces } from '@dockflow/plugin-code/functions/vscode-light-modern-suite';
import { TRPCError } from '@trpc/server';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { workspaceMembers } from './db/workspace-schema';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { isMachineOwner } from './machine-owner';
import { notifyPayload } from './notify-payload';
import { ensurePersonalWorkspaceId } from './personal-workspace';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { settingsCache, settingsCacheKey } from './settings-cache';
import { readUserSettings } from './settings-rows/read-user-settings';
import { readWorkspaceSettings } from './settings-rows/read-workspace-settings';
import { writeUserSettings } from './settings-rows/write-user-settings';
import { writeWorkspaceSettings } from './settings-rows/write-workspace-settings';

const MAX_SETTINGS_BYTES = 256 * 1024;

/**
 * Per-account settings values, stored as per-key rows
 * (`user_settings(user_id, key, value, version)`, database.md §1)
 * plus shared-workspace defaults in `workspace_settings`. The client
 * renders the form dynamically from `settings.yaml` (project root)
 * and speaks the flat key/value object; assembly/diff live in
 * `settings-rows/`. A member's own key wins over the workspace
 * default in `resolve`.
 */

type Db = ReturnType<typeof requireDb>;

async function requireWorkspaceRole(
  db: Db,
  workspaceId: string,
  userId: string,
  roles: string[],
): Promise<void> {
  const [member] = await db
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
    .limit(1);
  if (!member || !roles.includes(member.role)) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Workspace access required' });
  }
}

const workspaceSettingsInput = z.object({
  workspaceId: z.string().uuid(),
  data: jsonObjectWithinBytes(MAX_SETTINGS_BYTES),
  baseUpdatedAt: z.string().max(64).optional(),
  baseVersion: z.number().int().min(1).optional(),
});
export const settingsRouter = t.router({
  get: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    // Cache-aside (database.md §17): delete-on-write in save below,
    // TTL backstop, key carries tenant + personal workspace segment
    // (workspace_id backfill, row 27) so a workspace prefix
    // invalidation reaches it and no key crosses a workspace boundary.
    const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
    return settingsCache.get(settingsCacheKey(ctx.session.user.id, workspaceId), async () => {
      const assembled = await readUserSettings(db, ctx.session.user.id);
      if (!assembled) return { data: null, updatedAt: null, version: null };
      return {
        data: assembled.data,
        updatedAt: assembled.updatedAt.toISOString(),
        version: assembled.version,
      };
    });
  }),
  save: protectedProcedure
    .input(
      z.object({
        data: jsonObjectWithinBytes(MAX_SETTINGS_BYTES),
        baseUpdatedAt: z.string().max(64).optional(),
        /** §10 optimistic-concurrency base; conflicts when stale. */
        baseVersion: z.number().int().min(1).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (Buffer.byteLength(JSON.stringify(input.data), 'utf8') > MAX_SETTINGS_BYTES) {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Settings data exceeds 256 KB',
        });
      }
      const db = requireDb();
      // Server-protected key: revealing app-internal DB tables is an
      // owner-only capability (see database.ts). Non-owner saves have
      // the key stripped so the stored value can never claim otherwise.
      const data = Object.fromEntries(Object.entries(input.data));
      if (
        data['database.showInternalTables'] === true &&
        !(await isMachineOwner(ctx.session.user))
      ) {
        delete data['database.showInternalTables'];
      }
      // Per-key diff write under the account lock (§1/§10): the
      // baseVersion/baseUpdatedAt check and the row writes are one
      // transaction, so a concurrent save is never clobbered. A
      // stale base returns the stored record as `conflict` data
      // (mirrors `layouts.save`) instead of throwing CONFLICT, so
      // the expected sync outcome never lands in the browser
      // console/network log as a 409.
      const saved = await writeUserSettings(db, ctx.session.user.id, data, {
        baseVersion: input.baseVersion,
        baseUpdatedAt: input.baseUpdatedAt,
      });
      if (!saved.conflict) {
        const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
        const key = settingsCacheKey(ctx.session.user.id, workspaceId);
        settingsCache.invalidate(key);
        // Cross-instance invalidation poke (§17/§22); TTL bounds
        // staleness if the poke is missed.
        await db
          .execute(sql`select pg_notify('dockflow_cache_invalidate', ${notifyPayload(key)})`)
          .catch((error: unknown) => {
            console.error('[cache] invalidation notify failed:', error);
          });
      }
      return {
        updatedAt: saved.updatedAt.toISOString(),
        version: saved.version,
        conflict: saved.conflict
          ? {
              data: saved.conflict.data,
              updatedAt: saved.conflict.updatedAt.toISOString(),
              version: saved.conflict.version,
            }
          : null,
      };
    }),
  /** Shared-workspace setting defaults: members read, owner/admin write. */
  workspaceGet: protectedProcedure
    .input(z.object({ workspaceId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      await requireWorkspaceRole(db, input.workspaceId, ctx.session.user.id, [
        'owner',
        'admin',
        'member',
      ]);
      const assembled = await readWorkspaceSettings(db, input.workspaceId);
      if (!assembled) return { data: null, updatedAt: null, version: null };
      return {
        data: assembled.data,
        updatedAt: assembled.updatedAt.toISOString(),
        version: assembled.version,
      };
    }),
  workspaceSave: protectedProcedure
    .input(workspaceSettingsInput)
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await requireWorkspaceRole(db, input.workspaceId, ctx.session.user.id, ['owner', 'admin']);
      const saved = await writeWorkspaceSettings(
        db,
        input.workspaceId,
        ctx.session.user.id,
        Object.fromEntries(Object.entries(input.data)),
        { baseVersion: input.baseVersion, baseUpdatedAt: input.baseUpdatedAt },
      );
      // Same conflict-as-data contract as `save` above.
      return {
        updatedAt: saved.updatedAt.toISOString(),
        version: saved.version,
        conflict: saved.conflict
          ? {
              data: saved.conflict.data,
              updatedAt: saved.conflict.updatedAt.toISOString(),
              version: saved.conflict.version,
            }
          : null,
      };
    }),
  /**
   * Effective settings for one workspace: workspace defaults under
   * the member's own per-key rows (own key wins).
   */
  resolve: protectedProcedure
    .input(z.object({ workspaceId: z.string().uuid() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      await requireWorkspaceRole(db, input.workspaceId, ctx.session.user.id, [
        'owner',
        'admin',
        'member',
      ]);
      const [workspace, own] = await Promise.all([
        readWorkspaceSettings(db, input.workspaceId),
        readUserSettings(db, ctx.session.user.id),
      ]);
      return { data: { ...(workspace?.data ?? {}), ...(own?.data ?? {}) } };
    }),
  /**
   * VS Code extension updates (parity §14, PLAN row 49): plan
   * auto-update / Update All / ignored updates from installed and
   * latest version data, optionally recording or clearing an
   * ignored version first. Pure computation; no extension host,
   * nothing downloads or installs.
   */
  extensionsUpdatePlan: protectedProcedure
    .input(
      z.object({
        candidates: z
          .array(
            z.object({
              id: z.string().max(200),
              installedVersion: z.string().max(100),
              latestStableVersion: z.string().max(100).optional(),
              latestPrereleaseVersion: z.string().max(100).optional(),
              prereleaseOptIn: z.boolean().optional(),
              enabled: z.boolean().optional(),
              builtin: z.boolean().optional(),
            }),
          )
          .max(1000),
        autoUpdate: z.union([z.string().max(50), z.boolean()]).optional(),
        ignoredVersions: z.record(z.string().max(200), z.string().max(100)).optional(),
        ignore: z.object({ id: z.string().max(200), version: z.string().max(100) }).optional(),
        clearIgnore: z.string().max(200).optional(),
      }),
    )
    .mutation(({ input }) => {
      let ignoredVersions = input.ignoredVersions ?? {};
      let issues: ReturnType<typeof ignoreExtensionUpdate>['issues'] = [];
      if (input.ignore) {
        const next = ignoreExtensionUpdate(ignoredVersions, input.ignore.id, input.ignore.version);
        ignoredVersions = next.ignoredVersions;
        issues = next.issues;
      }
      if (input.clearIgnore) {
        ignoredVersions = clearIgnoredExtensionUpdate(ignoredVersions, input.clearIgnore);
      }
      return {
        issues,
        ignoredVersions,
        plan: planExtensionUpdates(input.candidates, {
          autoUpdate: input.autoUpdate,
          ignoredVersions,
        }),
      };
    }),
  /**
   * Debug launch configurations (VS Code parity §12, PLAN 80):
   * parse/validate a launch.json payload and optionally resolve one
   * configuration/compound; pure computation, starts nothing.
   */
  debugLaunch: protectedProcedure
    .input(
      z.object({
        launch: z.unknown(),
        name: z.string().max(200).optional(),
        variables: z
          .object({
            workspaceFolder: z.string().max(2000).optional(),
            workspaceFolderBasename: z.string().max(500).optional(),
            file: z.string().max(2000).optional(),
            fileBasename: z.string().max(500).optional(),
            fileDirname: z.string().max(2000).optional(),
            fileExtname: z.string().max(100).optional(),
            relativeFile: z.string().max(2000).optional(),
            cwd: z.string().max(2000).optional(),
            env: z.record(z.string(), z.string().max(2000)).optional(),
            config: z.record(z.string(), z.string().max(2000)).optional(),
            input: z.record(z.string(), z.string().max(2000)).optional(),
          })
          .optional(),
      }),
    )
    .mutation(({ input }) => {
      const { file, issues } = parseLaunchFile(input.launch);
      return {
        issues,
        picker: launchPickerEntries(file),
        resolved: input.name ? resolveLaunch(file, input.name, input.variables ?? {}) : null,
      };
    }),
  /**
   * Light Modern visual suite, headless half (VS Code parity
   * §17/§26, PLAN 82): audit resolved theme vars for light
   * surfaces, contrast floors and the exact editor hex.
   */
  lightModernAudit: protectedProcedure
    .input(z.object({ vars: z.record(z.string().max(200), z.string().max(200)) }))
    .mutation(({ input }) => auditLightModernSurfaces(input.vars)),
  /**
   * TextMate token colours (VS Code parity §17): resolve a theme's
   * `tokenColors` rules against one token's scope stack —
   * descendant/exclusion selectors, TextMate ranking, independent
   * foreground/background/fontStyle cascade, named refusals.
   */
  tokenStyle: protectedProcedure
    .input(
      z.object({
        rules: z
          .array(
            z.object({
              name: z.string().max(200).optional(),
              scope: z
                .union([z.string().max(2000), z.array(z.string().max(2000)).max(64)])
                .optional(),
              settings: z.object({
                foreground: z.string().max(64).optional(),
                background: z.string().max(64).optional(),
                fontStyle: z.string().max(200).optional(),
              }),
            }),
          )
          .max(1024),
        scopeStack: z.array(z.string().max(500)).max(64),
      }),
    )
    .mutation(({ input }) => resolveTokenStyle(input.rules, input.scopeStack)),
  /**
   * VS Code extension colour contributions (parity §14, PLAN row 46):
   * build the `contributes.colors` registry from extension manifests
   * and resolve it for a theme kind plus user
   * `workbench.colorCustomizations`. Pure computation; nothing is
   * registered, painted or persisted.
   */
  extensionsColors: protectedProcedure
    .input(
      z.object({
        extensions: z
          .array(
            z.object({
              extensionId: z.string().max(300),
              colors: z.array(z.unknown()).max(1000).optional(),
            }),
          )
          .max(1000)
          .optional(),
        kind: z.enum(['dark', 'light', 'highContrast', 'highContrastLight']).optional(),
        themeName: z.string().max(200).optional(),
        customizations: z.record(z.string().max(300), z.unknown()).optional(),
      }),
    )
    .mutation(({ input }) =>
      planExtensionColors(
        omitUndefined({
          extensions: input.extensions?.map((extension) => omitUndefined(extension)),
          kind: input.kind,
          themeName: input.themeName,
          customizations: input.customizations,
        }),
      ),
    ),
});
