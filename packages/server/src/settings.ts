import { userSettings } from '@dockflow/client/db/schema';
import {
  assertReadableSchemaVersion,
  CURRENT_PAYLOAD_SCHEMA_VERSION,
} from '@dockflow/client/db/schema-version';
import {
  launchPickerEntries,
  parseLaunchFile,
  resolveLaunch,
} from '@dockflow/client/lib/debug-launch';
import {
  filterExtensions,
  parseExtensionsFile,
  parseExtensionsQuery,
  resolveRecommendations,
} from '@dockflow/client/lib/vscode-extensions';
import {
  clearIgnoredExtensionUpdate,
  ignoreExtensionUpdate,
  planExtensionUpdates,
} from '@dockflow/client/lib/vscode-extension-updates';
import {
  applyExtensionAction,
  extensionEnablementCounts,
  planExtensionInstall,
  planExtensionUninstall,
  resolveExtensionEnablement,
} from '@dockflow/client/lib/vscode-extension-lifecycle';
import { auditLightModernSurfaces } from '@dockflow/client/lib/vscode-light-modern-suite';
import { TRPCError } from '@trpc/server';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { assertRecordVersionCurrent } from './assert-record-version-current';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { isMachineOwner } from './assistant';
import { jsonObjectInput, jsonObjectWithinBytes } from './bounded-json';
import { readValidatedPayload } from './db/read-validated-payload';
import { notifyPayload } from './notify-payload';
import { ensurePersonalWorkspaceId } from './personal-workspace';
import { protectedProcedure, requireDb, t } from './procedure';
import { settingsCache, settingsCacheKey } from './settings-cache';

const MAX_SETTINGS_BYTES = 256 * 1024;

/**
 * Per-user settings values. The client renders the form dynamically from
 * `settings.yaml` (project root) and stores flat key/value JSON here; the
 * server treats it as an opaque object, like layouts.
 */
export const settingsRouter = t.router({
  get: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    // Cache-aside (database.md §17): delete-on-write in save below,
    // TTL backstop, key carries tenant + personal workspace segment
    // (workspace_id backfill, row 27) so a workspace prefix
    // invalidation reaches it and no key crosses a workspace boundary.
    const workspaceId = await ensurePersonalWorkspaceId(db, ctx.session.user.id);
    return settingsCache.get(settingsCacheKey(ctx.session.user.id, workspaceId), async () => {
      const [row] = await db
        .select()
        .from(userSettings)
        .where(eq(userSettings.userId, ctx.session.user.id))
        .limit(1);
      if (!row) return { data: null, updatedAt: null, version: null };
      return {
        data: readValidatedPayload('user_settings', row.schemaVersion, row.data, jsonObjectInput),
        updatedAt: row.updatedAt.toISOString(),
        version: row.version,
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
      const [stored] = await db
        .select({
          schemaVersion: userSettings.schemaVersion,
          updatedAt: userSettings.updatedAt,
          version: userSettings.version,
        })
        .from(userSettings)
        .where(eq(userSettings.userId, ctx.session.user.id))
        .limit(1);
      if (input.baseUpdatedAt) {
        assertWriteBaseCurrent(input.baseUpdatedAt, stored?.updatedAt);
      }
      assertRecordVersionCurrent(input.baseVersion, stored?.version);
      // Settings written by a newer build are never overwritten by
      // this one (schema_version read contract, #295).
      if (stored) assertReadableSchemaVersion('user_settings', stored.schemaVersion);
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
      const updatedAt = new Date();
      // §10: version increments atomically with the write; a named
      // baseVersion also gates the upsert itself (setWhere), so a
      // save landing after the pre-check still conflicts instead of
      // being clobbered.
      const [saved] = await db
        .insert(userSettings)
        .values({
          userId: ctx.session.user.id,
          data,
          schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
          updatedAt,
        })
        .onConflictDoUpdate({
          target: userSettings.userId,
          set: {
            data,
            schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
            updatedAt,
            version: sql`${userSettings.version} + 1`,
          },
          ...(input.baseVersion !== undefined
            ? { setWhere: eq(userSettings.version, input.baseVersion) }
            : {}),
        })
        .returning({ version: userSettings.version });
      if (!saved) {
        const [current] = await db
          .select({ version: userSettings.version })
          .from(userSettings)
          .where(eq(userSettings.userId, ctx.session.user.id))
          .limit(1);
        assertRecordVersionCurrent(input.baseVersion, current?.version);
        throw new TRPCError({ code: 'CONFLICT', message: 'Settings changed concurrently' });
      }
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
      return { updatedAt: updatedAt.toISOString(), version: saved.version };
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
   * VS Code extension lifecycle (parity §14, PLAN row 49): resolve
   * effective enablement (workspace override over global over
   * default), optionally apply one install/uninstall/enable/disable
   * action, and plan installs (dependencies + packs) and an
   * uninstall (dependents named). Pure computation; no extension
   * host, nothing downloads, installs or runs.
   */
  extensionsLifecycle: protectedProcedure
    .input(
      z.object({
        installed: z
          .array(
            z.object({
              id: z.string().max(200),
              version: z.string().max(100).optional(),
              builtin: z.boolean().optional(),
              enabled: z.boolean().optional(),
              extensionDependencies: z.array(z.string().max(200)).max(100).optional(),
              extensionPack: z.array(z.string().max(200)).max(100).optional(),
            }),
          )
          .max(1000),
        workspaceOverrides: z.record(z.string().max(200), z.boolean()).optional(),
        action: z
          .object({
            kind: z.enum([
              'install',
              'uninstall',
              'enable',
              'disable',
              'enable-workspace',
              'disable-workspace',
              'clear-workspace-override',
            ]),
            id: z.string().max(200),
            version: z.string().max(100).optional(),
            builtin: z.boolean().optional(),
            extensionDependencies: z.array(z.string().max(200)).max(100).optional(),
            extensionPack: z.array(z.string().max(200)).max(100).optional(),
          })
          .optional(),
        installPlan: z
          .object({
            requested: z.array(z.string().max(200)).max(100),
            catalogue: z
              .array(
                z.object({
                  id: z.string().max(200),
                  version: z.string().max(100).optional(),
                  builtin: z.boolean().optional(),
                  enabled: z.boolean().optional(),
                  extensionDependencies: z.array(z.string().max(200)).max(100).optional(),
                  extensionPack: z.array(z.string().max(200)).max(100).optional(),
                }),
              )
              .max(1000),
          })
          .optional(),
        uninstallPlanId: z.string().max(200).optional(),
      }),
    )
    .mutation(({ input }) => {
      const workspaceOverrides = input.workspaceOverrides ?? {};
      const actionResult = input.action
        ? applyExtensionAction({ installed: input.installed, workspaceOverrides }, input.action)
        : null;
      const state = actionResult?.state ?? { installed: input.installed, workspaceOverrides };
      const resolved = resolveExtensionEnablement(state.installed, state.workspaceOverrides);
      return {
        action: actionResult
          ? { applied: actionResult.applied, issues: actionResult.issues }
          : null,
        state,
        extensions: resolved.extensions,
        issues: resolved.issues,
        counts: extensionEnablementCounts(resolved.extensions),
        installPlan: input.installPlan
          ? planExtensionInstall(
              input.installPlan.requested,
              input.installPlan.catalogue,
              state.installed,
            )
          : null,
        uninstallPlan: input.uninstallPlanId
          ? planExtensionUninstall(input.uninstallPlanId, state.installed)
          : null,
      };
    }),
});
