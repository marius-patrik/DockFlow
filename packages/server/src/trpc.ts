import { checkDatabase } from '@dockflow/client/db/index';
import { layouts } from '@dockflow/client/db/schema';
import { CURRENT_PAYLOAD_SCHEMA_VERSION } from '@dockflow/client/db/schema-version';
import { canonicalJson } from '@dockflow/client/lib/save-queue/canonical-json';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { acpRouter } from './acp';
import { adminRouter } from './admin';
import { agentRouter } from './agent';
import { assistantRouter } from './assistant';
import { configuredProviders } from './auth';
import { backupRouter } from './backup';
import { blenderRouter } from './blender';
import { blobsRouter } from './blobs';
import { jsonObjectInput } from './bounded-json';
import { browserRouter } from './browser';
import { cadRouter } from './cad';
import { clipboardRouter } from './clipboard';
import { contextRouter } from './context-bus';
import { databaseRouter } from './database';
import { readValidatedPayload } from './db/read-validated-payload';
import { diagramsRouter } from './diagrams';
import { documentRouter } from './document';
import { filesRouter } from './files';
import { getAuth } from './get-auth';
import { getPasskeyConfig } from './get-passkey-config';
import { gitRouter } from './git';
import { githubProcedures } from './github';
import { githubAccountProcedures } from './github-account';
import { githubActionsProcedures } from './github-actions';
import { githubActionsExtraProcedures } from './github-actions-extra';
import { githubAdminProcedures } from './github-admin';
import { githubAdminActionsProcedures } from './github-admin-actions';
import { githubAuthRouter } from './github-auth';
import { githubCodeProcedures } from './github-code';
import { githubCodespacesProcedures } from './github-codespaces';
import { githubCommentMinimizeProcedures } from './github-comment-minimize';
import { githubCommitOpsProcedures } from './github-commit-ops';
import { githubDiscoveryProcedures } from './github-discovery';
import { githubDiscussionsProcedures } from './github-discussions';
import { githubInsightsProcedures } from './github-insights';
import { githubIssueRelationsProcedures } from './github-issue-relations';
import { githubOrgSettingsProcedures } from './github-org-settings';
import { githubPrFilesProcedures } from './github-pr-files';
import { githubPrReadinessProcedures } from './github-pr-readiness';
import { githubProjectsProcedures } from './github-projects';
import { githubRefsProcedures } from './github-refs';
import { githubReviewThreadsProcedures } from './github-review-threads';
import { githubSearchNotificationsProcedures } from './github-search-notifications';
import { githubSecurityProcedures } from './github-security';
import { githubSocialProcedures } from './github-social';
import { githubThreadDiscoveryProcedures } from './github-thread-discovery';
import { githubThreadsProcedures } from './github-threads';
import { githubWikiProcedures } from './github-wiki';
import { hostsRouter } from './hosts';
import { illustratorRouter } from './illustrator';
import { imageRouter } from './image';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { keychainRouter } from './keychain';
import { kicadRouter } from './kicad';
import { lspRouter } from './lsp/router';
import { mcpRouter } from './mcp/router';
import { musicRouter } from './music';
import { nodesRouter } from './nodes';
import { pdfRouter } from './pdf';
import { pluginsRouter } from './plugin-scope';
import { presentationsRouter } from './presentations';
import { protectedProcedure, publicProcedure, t } from './procedure';
import { profilesRouter } from './profiles';
import { providerAccessToken } from './provider-access-token';
import { providerFetch } from './provider-fetch';
import { remoteRouter } from './remote';
import { reposRouter } from './repos';
import { requireDb } from './require-db';
import { resolveHealth } from './resolve-health';
import { searchRouter } from './search-router';
import { settingsRouter } from './settings';
import { setupRouter } from './setup';
import { sheetRouter } from './sheet';
import { versionHistoryProcedures } from './version-history/version-history-procedures';
import { videoRouter } from './video';
import { wallpaperRouter } from './wallpaper/wallpaper-router';
import { workspacesRouter } from './workspaces';

const MAX_LAYOUT_BYTES = 512 * 1024;

export const appRouter = t.router({
  health: publicProcedure.query(async () => {
    const health = resolveHealth(await checkDatabase());
    return { ok: health.ok, database: health.database, time: new Date().toISOString() };
  }),
  me: publicProcedure.query(({ ctx }) => ctx.session?.user ?? null),
  authProviders: publicProcedure.query(() => {
    const passkey = getPasskeyConfig();
    return {
      ...configuredProviders,
      passkey: Boolean(passkey),
      // Client shows passkey UI only on an origin the ceremony accepts.
      passkeyOrigins: passkey?.origins ?? [],
    };
  }),
  admin: adminRouter,
  backup: backupRouter,
  workspaces: workspacesRouter,
  blobs: blobsRouter,
  /** Version history list/restore/prune (database.md §10); auto-MCP. */
  versionHistory: versionHistoryProcedures,
  db: databaseRouter,
  settings: settingsRouter,
  search: searchRouter,
  plugins: pluginsRouter,
  wallpaper: wallpaperRouter,
  setup: setupRouter,
  profiles: profilesRouter,
  diagrams: diagramsRouter,
  presentations: presentationsRouter,
  sheet: sheetRouter,
  blender: blenderRouter,
  files: filesRouter,
  git: gitRouter,
  repos: reposRouter,
  hosts: hostsRouter,
  remote: remoteRouter,
  lsp: lspRouter,
  githubAuth: githubAuthRouter,
  agent: agentRouter,
  // Legacy alias: pre-rename clients call the Agent router as `chat`.
  chat: agentRouter,
  context: contextRouter,
  mcp: mcpRouter,
  clipboard: clipboardRouter,
  acp: acpRouter,
  assistant: assistantRouter,
  browser: browserRouter,
  keychain: keychainRouter,
  kicad: kicadRouter,
  cad: cadRouter,
  document: documentRouter,
  illustrator: illustratorRouter,
  image: imageRouter,
  pdf: pdfRouter,
  video: videoRouter,
  music: musicRouter,
  nodes: nodesRouter,
  layouts: t.router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(layouts)
        .where(eq(layouts.userId, ctx.session.user.id))
        .limit(1);
      if (!row) {
        return { data: null, updatedAt: null, version: null };
      }
      return {
        data: readValidatedPayload(
          'layouts',
          row.schemaVersion,
          row.data,
          jsonObjectInput,
        ) as unknown,
        updatedAt: row.updatedAt.toISOString(),
        version: row.version,
      };
    }),
    save: protectedProcedure
      .input(
        z.object({
          data: jsonObjectWithinBytes(MAX_LAYOUT_BYTES),
          baseUpdatedAt: z.string().max(64).optional(),
          /** §10 optimistic-concurrency base; conflicts when stale. */
          baseVersion: z.number().int().min(1).optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const [row] = await db
          .select({
            data: layouts.data,
            schemaVersion: layouts.schemaVersion,
            updatedAt: layouts.updatedAt,
            version: layouts.version,
          })
          .from(layouts)
          .where(eq(layouts.userId, ctx.session.user.id))
          .limit(1);
        // A layout written by a newer build is never overwritten by
        // this one (schema_version read contract, #295).
        const stored = row
          ? readValidatedPayload('layouts', row.schemaVersion, row.data, jsonObjectInput)
          : null;
        // Idempotent re-save: the stored layout already is this exact
        // blob (echo save, another tab/device saved it first). Return
        // the existing version without writing — no 409 for a stale
        // base, and no `updatedAt` bump staling every other client's
        // base into its own 409/retry cycle.
        if (row && canonicalJson(stored) === canonicalJson(input.data)) {
          return { updatedAt: row.updatedAt.toISOString(), version: row.version, conflict: null };
        }
        // A stale base is an expected sync outcome the client turns
        // into a keep-mine/use-server choice, not an HTTP error:
        // returning it keeps the browser console clean and carries
        // the server copy in the same round trip.
        if (
          row &&
          ((input.baseUpdatedAt &&
            row.updatedAt.getTime() > new Date(input.baseUpdatedAt).getTime()) ||
            (input.baseVersion !== undefined && row.version !== input.baseVersion))
        ) {
          return {
            updatedAt: row.updatedAt.toISOString(),
            version: row.version,
            conflict: {
              data: stored as unknown,
              updatedAt: row.updatedAt.toISOString(),
              version: row.version,
            },
          };
        }
        const updatedAt = new Date();
        // §10: version increments atomically with the write; a named
        // baseVersion also gates the upsert itself (setWhere), so a
        // save landing after the pre-check returns the merge
        // conflict instead of being clobbered.
        const [saved] = await db
          .insert(layouts)
          .values({
            userId: ctx.session.user.id,
            data: input.data,
            schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
            updatedAt,
          })
          .onConflictDoUpdate({
            target: layouts.userId,
            set: {
              data: input.data,
              schemaVersion: CURRENT_PAYLOAD_SCHEMA_VERSION,
              updatedAt,
              version: sql`${layouts.version} + 1`,
            },
            ...(input.baseVersion !== undefined
              ? { setWhere: eq(layouts.version, input.baseVersion) }
              : {}),
          })
          .returning({ version: layouts.version });
        if (!saved) {
          const [current] = await db
            .select()
            .from(layouts)
            .where(eq(layouts.userId, ctx.session.user.id))
            .limit(1);
          if (!current) throw new Error('layout vanished during save');
          return {
            updatedAt: current.updatedAt.toISOString(),
            version: current.version,
            conflict: {
              data: readValidatedPayload(
                'layouts',
                current.schemaVersion,
                current.data,
                jsonObjectInput,
              ) as unknown,
              updatedAt: current.updatedAt.toISOString(),
              version: current.version,
            },
          };
        }
        return { updatedAt: updatedAt.toISOString(), version: saved.version, conflict: null };
      }),
  }),
  integrations: t.router({
    status: protectedProcedure.query(async ({ ctx }) => {
      const accounts = await getAuth().api.listUserAccounts({ headers: ctx.headers });
      return accounts.map((account) => ({
        providerId: account.providerId,
        accountId: account.accountId,
        scopes: account.scopes,
      }));
    }),
    ...githubProcedures,
    ...githubActionsProcedures,
    ...githubActionsExtraProcedures,
    ...githubSocialProcedures,
    ...githubRefsProcedures,
    ...githubThreadsProcedures,
    ...githubAdminProcedures,
    ...githubAdminActionsProcedures,
    ...githubCodeProcedures,
    ...githubSearchNotificationsProcedures,
    ...githubAccountProcedures,
    ...githubProjectsProcedures,
    ...githubSecurityProcedures,
    ...githubInsightsProcedures,
    ...githubThreadDiscoveryProcedures,
    ...githubPrReadinessProcedures,
    ...githubPrFilesProcedures,
    ...githubIssueRelationsProcedures,
    ...githubOrgSettingsProcedures,
    ...githubWikiProcedures,
    ...githubDiscussionsProcedures,
    ...githubCommentMinimizeProcedures,
    ...githubReviewThreadsProcedures,
    ...githubDiscoveryProcedures,
    ...githubCommitOpsProcedures,
    ...githubCodespacesProcedures,
    googleDriveFiles: protectedProcedure.query(async ({ ctx }) => {
      const accessToken = await providerAccessToken(ctx.headers, 'google');
      const data = await providerFetch<{
        files?: Array<{ id: string; name: string; mimeType: string; modifiedTime?: string }>;
      }>(
        'https://www.googleapis.com/drive/v3/files?pageSize=10&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime)',
        accessToken,
      );
      return data.files ?? [];
    }),
    googleCalendarEvents: protectedProcedure.query(async ({ ctx }) => {
      const accessToken = await providerAccessToken(ctx.headers, 'google');
      const params = new URLSearchParams({
        maxResults: '10',
        orderBy: 'startTime',
        singleEvents: 'true',
        timeMin: new Date().toISOString(),
      });
      const data = await providerFetch<{
        items?: Array<{
          id: string;
          summary?: string | undefined;
          start?: { dateTime?: string; date?: string | undefined };
        }>;
      }>(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, accessToken);
      return (data.items ?? []).map((event) => ({
        id: event.id,
        summary: event.summary ?? '(no title)',
        start: event.start?.dateTime ?? event.start?.date ?? null,
      }));
    }),
  }),
});

export type AppRouter = typeof appRouter;
