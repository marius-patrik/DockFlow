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
import { checkDatabase } from './db/index';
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
import { layoutsRouter } from './layouts-router';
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
  layouts: layoutsRouter,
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
