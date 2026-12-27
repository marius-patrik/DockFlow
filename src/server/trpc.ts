import { initTRPC, TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { checkDatabase, getDb } from '../db';
import { notes } from '../db/schema';
import { auth, configuredProviders, type Session } from './auth';

export interface Context {
  session: Session | null;
  headers: Headers;
}

const t = initTRPC.context<Context>().create();

const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' });
  }
  return next({ ctx: { session: ctx.session, headers: ctx.headers } });
});

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'DATABASE_URL is not configured',
    });
  }
  return db;
}

/**
 * Resolve a fresh OAuth access token for a linked provider account.
 * Better Auth stores the tokens from sign-in/link and refreshes them
 * (Google/GitHub refresh tokens) when they have expired.
 */
async function providerAccessToken(headers: Headers, providerId: string): Promise<string> {
  const accounts = await auth.api.listUserAccounts({ headers });
  const account = accounts.find((entry) => entry.providerId === providerId);
  if (!account) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: `${providerId} is not linked to your account`,
    });
  }
  const token = await auth.api.getAccessToken({
    body: { accountId: account.id },
    headers,
  });
  if (!token.accessToken) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: `No ${providerId} access token available; re-link the account`,
    });
  }
  return token.accessToken;
}

async function providerFetch<T>(url: string, accessToken: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: 'application/json',
      'user-agent': 'Dockflow',
    },
  });
  if (!response.ok) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Provider API returned ${response.status}`,
    });
  }
  return (await response.json()) as T;
}

export const appRouter = t.router({
  health: t.procedure.query(async () => ({
    ok: true,
    database: await checkDatabase(),
    time: new Date().toISOString(),
  })),
  me: t.procedure.query(({ ctx }) => ctx.session?.user ?? null),
  authProviders: t.procedure.query(() => configuredProviders),
  notes: t.router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      return db
        .select()
        .from(notes)
        .where(eq(notes.userId, ctx.session.user.id))
        .orderBy(desc(notes.createdAt))
        .limit(50);
    }),
    create: protectedProcedure
      .input(z.object({ body: z.string().trim().min(1).max(2000) }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const [note] = await db
          .insert(notes)
          .values({ body: input.body, userId: ctx.session.user.id })
          .returning();
        return note;
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await db
          .delete(notes)
          .where(and(eq(notes.id, input.id), eq(notes.userId, ctx.session.user.id)));
        return { deleted: input.id };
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
    githubRepos: protectedProcedure.query(async ({ ctx }) => {
      const accessToken = await providerAccessToken(ctx.headers, 'github');
      const repos = await providerFetch<
        Array<{
          id: number;
          full_name: string;
          private: boolean;
          html_url: string;
          updated_at: string;
        }>
      >('https://api.github.com/user/repos?per_page=10&sort=updated', accessToken);
      return repos.map((repo) => ({
        id: repo.id,
        fullName: repo.full_name,
        private: repo.private,
        url: repo.html_url,
        updatedAt: repo.updated_at,
      }));
    }),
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
