import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { checkDatabase } from '../db';
import { layouts } from '../db/schema';
import { acpRouter } from './acp';
import { auth, configuredProviders } from './auth';
import { browserRouter } from './browser';
import { chatRouter } from './chat';
import { clipboardRouter } from './clipboard';
import { databaseRouter } from './database';
import { diagramsRouter } from './diagrams';
import { documentRouter } from './document';
import { filesRouter } from './files';
import { gitRouter } from './git';
import { githubProcedures } from './github';
import { githubAuthRouter } from './github-auth';
import { keychainRouter } from './keychain';
import { pdfRouter } from './pdf';
import { percyRouter } from './percy';
import { protectedProcedure, providerAccessToken, providerFetch, requireDb, t } from './procedure';
import { settingsRouter } from './settings';

export type { Context } from './procedure';

const MAX_LAYOUT_BYTES = 512 * 1024;

export const appRouter = t.router({
  health: t.procedure.query(async () => ({
    ok: true,
    database: await checkDatabase(),
    time: new Date().toISOString(),
  })),
  me: t.procedure.query(({ ctx }) => ctx.session?.user ?? null),
  authProviders: t.procedure.query(() => configuredProviders),
  db: databaseRouter,
  settings: settingsRouter,
  diagrams: diagramsRouter,
  files: filesRouter,
  git: gitRouter,
  githubAuth: githubAuthRouter,
  chat: chatRouter,
  clipboard: clipboardRouter,
  acp: acpRouter,
  percy: percyRouter,
  browser: browserRouter,
  keychain: keychainRouter,
  document: documentRouter,
  pdf: pdfRouter,
  layouts: t.router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(layouts)
        .where(eq(layouts.userId, ctx.session.user.id))
        .limit(1);
      if (!row) {
        return { data: null, updatedAt: null };
      }
      return { data: row.data as unknown, updatedAt: row.updatedAt.toISOString() };
    }),
    save: protectedProcedure
      .input(z.object({ data: z.unknown() }))
      .mutation(async ({ ctx, input }) => {
        if (typeof input.data !== 'object' || input.data === null || Array.isArray(input.data)) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Layout data must be a JSON object',
          });
        }
        const serialized = JSON.stringify(input.data);
        if (Buffer.byteLength(serialized, 'utf8') > MAX_LAYOUT_BYTES) {
          throw new TRPCError({
            code: 'PAYLOAD_TOO_LARGE',
            message: 'Layout data exceeds 512 KB',
          });
        }
        const db = requireDb();
        const updatedAt = new Date();
        await db
          .insert(layouts)
          .values({ userId: ctx.session.user.id, data: input.data, updatedAt })
          .onConflictDoUpdate({
            target: layouts.userId,
            set: { data: input.data, updatedAt },
          });
        return { updatedAt: updatedAt.toISOString() };
      }),
  }),
  integrations: t.router({
    status: protectedProcedure.query(async ({ ctx }) => {
      const accounts = await auth.api.listUserAccounts({ headers: ctx.headers });
      return accounts.map((account) => ({
        providerId: account.providerId,
        accountId: account.accountId,
        scopes: account.scopes,
      }));
    }),
    ...githubProcedures,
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
          summary?: string;
          start?: { dateTime?: string; date?: string };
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
