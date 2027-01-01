import { type HostInfo, LOCAL_HOST } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, or } from 'drizzle-orm';
import { z } from 'zod';
import { sshHosts } from './db/tables/ssh-hosts';
import { userActiveHost } from './db/tables/user-active-host';
import { decodeKeysetCursor } from './decode-keyset-cursor';
import { activeHost } from './hosts/active-host';
import { clearHostCredential } from './hosts/clear-host-credential';
import { deleteSshKey } from './hosts/delete-ssh-key';
import { generateSshKey } from './hosts/generate-ssh-key';
import { getHostCredential } from './hosts/get-host-credential';
import { hostInfo } from './hosts/host-info';
import { listPortForwards } from './hosts/list-port-forwards';
import { listSshKeys } from './hosts/list-ssh-keys';
import { parseSshConfig } from './hosts/parse-ssh-config';
import { readUserSshConfig } from './hosts/read-user-ssh-config';
import { resolveIdentityFile } from './hosts/resolve-identity-file';
import { runOnHost } from './hosts/run-on-host';
import { setHostCredential } from './hosts/set-host-credential';
import { shellQuote } from './hosts/shell-quote';
import { startPortForward } from './hosts/start-port-forward';
import { stopPortForward } from './hosts/stop-port-forward';
import { SSH_CONFIG_MAX_BYTES } from './hosts/user-ssh-dir';
import { writeUserSshConfig } from './hosts/write-user-ssh-config';
import { hostsKeysetPage } from './hosts-keyset-page';
import { hostProcedure, t } from './procedure';
import { requireDb } from './require-db';

// Host values land in ssh argv: never option-shaped, never whitespace.
const hostToken = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !value.startsWith('-') && !/\s/.test(value), {
      message: 'must not start with a dash or contain whitespace',
    });
const hostInput = z.object({
  name: z.string().min(1).max(80),
  hostname: hostToken(255).refine((value) => value.length > 0 && !value.includes('@'), {
    message: 'hostname must not be empty or contain @',
  }),
  username: hostToken(80).nullable().optional(),
  port: z.number().int().min(1).max(65535).default(22),
  identityFile: z.string().max(500).nullable().optional(),
  proxyJump: hostToken(255).nullable().optional(),
  defaultPath: z.string().max(1000).nullable().optional(),
  authMethod: z
    .enum(['agent', 'identity-file', 'keychain-key', 'keychain-password'])
    .default('agent'),
  credentialItemId: z.string().max(200).nullable().optional(),
});

async function ownedHost(userId: string, id: number): Promise<HostInfo> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(sshHosts)
    .where(and(eq(sshHosts.id, id), eq(sshHosts.userId, userId)))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Host not found' });
  return hostInfo(row);
}

async function resolveHost(userId: string, hostId?: 'local' | number): Promise<HostInfo> {
  if (hostId === 'local') return LOCAL_HOST;
  if (typeof hostId === 'number') return ownedHost(userId, hostId);
  return activeHost(userId);
}

const credentialFor = (userId: string, host: HostInfo) =>
  typeof host.id === 'number' ? getHostCredential(userId, host.id) : null;

const hostIdInput = z.union([z.literal('local'), z.number().int().positive()]).optional();

function validateIdentityFile(userId: string, identityFile: string | null | undefined): void {
  if (!identityFile) return;
  try {
    resolveIdentityFile(userId, identityFile);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'Invalid identity file',
    });
  }
}

/** SSH host registry + transport (.agents/requirements/ssh-hosts.md). */
export const hostsRouter = t.router({
  /**
   * One keyset page of registered hosts (database.md §22),
   * oldest-first on `(created_at, id)`; pass the returned
   * `nextCursor` back as `cursor` for the next page. The built-in
   * local host rides the first page only, so paging through every
   * page yields each host exactly once.
   */
  list: hostProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(500).default(200),
          cursor: z.string().max(512).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const limit = input?.limit ?? 200;
      const cursor = input?.cursor ? decodeKeysetCursor(input.cursor) : null;
      const cursorId = cursor ? Number(cursor.id) : null;
      if (cursor && (!Number.isInteger(cursorId) || (cursorId as number) < 1)) {
        throw new Error('Invalid pagination cursor');
      }
      const rows = await db
        .select()
        .from(sshHosts)
        .where(
          and(
            eq(sshHosts.userId, ctx.session.user.id),
            cursor
              ? or(
                  gt(sshHosts.createdAt, new Date(cursor.createdAt)),
                  and(
                    eq(sshHosts.createdAt, new Date(cursor.createdAt)),
                    gt(sshHosts.id, cursorId as number),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(asc(sshHosts.createdAt), asc(sshHosts.id))
        .limit(limit + 1);
      const page = hostsKeysetPage(rows, limit);
      const active = await activeHost(ctx.session.user.id);
      return {
        hosts: [...(cursor ? [] : [LOCAL_HOST]), ...page.items.map(hostInfo)],
        activeId: active.id,
        nextCursor: page.nextCursor,
      };
    }),
  active: hostProcedure.query(async ({ ctx }) => activeHost(ctx.session.user.id)),
  create: hostProcedure.input(hostInput).mutation(async ({ ctx, input }) => {
    validateIdentityFile(ctx.session.user.id, input.identityFile);
    const db = requireDb();
    const [row] = await db
      .insert(sshHosts)
      .values({ userId: ctx.session.user.id, source: 'manual', ...input })
      .returning();
    return hostInfo(row!);
  }),
  update: hostProcedure
    .input(hostInput.extend({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      validateIdentityFile(ctx.session.user.id, input.identityFile);
      const db = requireDb();
      const { id, ...values } = input;
      const [row] = await db
        .update(sshHosts)
        .set({ ...values, updatedAt: new Date() })
        .where(and(eq(sshHosts.id, id), eq(sshHosts.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Host not found' });
      return hostInfo(row);
    }),
  delete: hostProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(sshHosts)
        .where(and(eq(sshHosts.id, input.id), eq(sshHosts.userId, ctx.session.user.id)));
      return { ok: true };
    }),
  importSshConfig: hostProcedure
    .input(z.object({ configText: z.string().min(1).max(SSH_CONFIG_MAX_BYTES) }))
    .mutation(async ({ ctx, input }) => {
      // The account's own config text, stored as the account config;
      // the server account's ~/.ssh is never read (PLAN row 25).
      let text: string;
      try {
        text = await writeUserSshConfig(ctx.session.user.id, input.configText);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Invalid ssh config',
        });
      }
      const db = requireDb();
      const parsed = parseSshConfig(text);
      const existing = await db
        .select()
        .from(sshHosts)
        .where(eq(sshHosts.userId, ctx.session.user.id));
      let imported = 0;
      for (const entry of parsed) {
        const values = {
          userId: ctx.session.user.id,
          name: entry.alias,
          hostname: entry.hostname,
          username: entry.username,
          port: entry.port,
          identityFile: entry.identityFile,
          proxyJump: entry.proxyJump,
          sshAlias: entry.alias,
          source: 'ssh-config',
          updatedAt: new Date(),
        };
        const match = existing.find((row) => row.sshAlias === entry.alias);
        if (match) await db.update(sshHosts).set(values).where(eq(sshHosts.id, match.id));
        else await db.insert(sshHosts).values(values);
        imported++;
      }
      return { imported, aliases: parsed.map((entry) => entry.alias) };
    }),
  test: hostProcedure.input(z.object({ hostId: hostIdInput })).mutation(async ({ ctx, input }) => {
    const host = await resolveHost(ctx.session.user.id, input.hostId);
    const started = Date.now();
    const result = await runOnHost(host, 'uname -a; hostname; pwd', {
      timeoutMs: 15_000,
      credential: credentialFor(ctx.session.user.id, host),
    });
    return {
      ok: result.exitCode === 0,
      latencyMs: Date.now() - started,
      output: result.stdout.trim(),
      error: result.exitCode === 0 ? null : result.stderr.trim() || `exit ${result.exitCode}`,
    };
  }),
  setActive: hostProcedure
    .input(z.object({ hostId: z.union([z.literal('local'), z.number().int().positive()]) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      if (input.hostId !== 'local') await ownedHost(ctx.session.user.id, input.hostId);
      const hostId = input.hostId === 'local' ? null : input.hostId;
      await db
        .insert(userActiveHost)
        .values({ userId: ctx.session.user.id, hostId, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: userActiveHost.userId,
          set: { hostId, updatedAt: new Date() },
        });
      // LSP sessions belong to a host; switching tears the old ones down.
      const { stopSessionsForUserExcept } = await import('./lsp/stop-sessions-for-user-except');
      await stopSessionsForUserExcept(ctx.session.user.id, input.hostId);
      return { activeId: input.hostId };
    }),
  exec: hostProcedure
    .input(
      z.object({
        hostId: hostIdInput,
        command: z.string().min(1).max(8000),
        timeoutMs: z.number().int().min(1000).max(120_000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const host = await resolveHost(ctx.session.user.id, input.hostId);
      return runOnHost(host, input.command, {
        timeoutMs: input.timeoutMs,
        credential: credentialFor(ctx.session.user.id, host),
      });
    }),
  listDir: hostProcedure
    .input(z.object({ hostId: hostIdInput, path: z.string().max(1000).default('.') }))
    .query(async ({ ctx, input }) => {
      const host = await resolveHost(ctx.session.user.id, input.hostId);
      const dir = input.path === '.' && host.defaultPath ? host.defaultPath : input.path;
      const result = await runOnHost(
        host,
        `ls -la -- ${shellQuote(dir)} 2>/dev/null || ls -la ${shellQuote(dir)}`,
      );
      if (result.exitCode !== 0)
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.stderr.trim() });
      return { path: dir, listing: result.stdout };
    }),
  readFile: hostProcedure
    .input(z.object({ hostId: hostIdInput, path: z.string().min(1).max(1000) }))
    .query(async ({ ctx, input }) => {
      if (/(^|\/)\.env(\.|$)/.test(input.path) && !input.path.endsWith('.env.example'))
        throw new TRPCError({ code: 'FORBIDDEN', message: '.env files are not readable' });
      const host = await resolveHost(ctx.session.user.id, input.hostId);
      const result = await runOnHost(host, `head -c 1048576 -- ${shellQuote(input.path)} | base64`);
      if (result.exitCode !== 0)
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.stderr.trim() });
      return { path: input.path, base64: result.stdout.replaceAll(/\s/g, '') };
    }),
  writeFile: hostProcedure
    .input(
      z.object({
        hostId: hostIdInput,
        path: z.string().min(1).max(1000),
        base64: z.string().max(8 * 1024 * 1024),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const host = await resolveHost(ctx.session.user.id, input.hostId);
      const result = await runOnHost(host, `base64 -d > ${shellQuote(input.path)}`, {
        stdin: input.base64,
      });
      if (result.exitCode !== 0)
        throw new TRPCError({ code: 'BAD_REQUEST', message: result.stderr.trim() });
      return { ok: true };
    }),
  setCredential: hostProcedure
    .input(
      z.object({
        hostId: z.number().int().positive(),
        kind: z.enum(['key', 'password']),
        secret: z.string().min(1).max(20000),
        passphrase: z.string().max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await ownedHost(ctx.session.user.id, input.hostId);
      setHostCredential(ctx.session.user.id, input.hostId, {
        kind: input.kind,
        secret: input.secret,
        passphrase: input.passphrase,
      });
      return { ok: true, expiresInMinutes: 15 };
    }),
  clearCredential: hostProcedure
    .input(z.object({ hostId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      clearHostCredential(ctx.session.user.id, input.hostId);
      return { ok: true };
    }),
  credentialStatus: hostProcedure
    .input(z.object({ hostId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => ({
      present: Boolean(getHostCredential(ctx.session.user.id, input.hostId)),
    })),
  sshConfig: hostProcedure.query(async ({ ctx }) => ({
    configText: await readUserSshConfig(ctx.session.user.id),
  })),
  setSshConfig: hostProcedure
    .input(z.object({ configText: z.string().max(SSH_CONFIG_MAX_BYTES) }))
    .mutation(async ({ ctx, input }) => {
      try {
        const configText = await writeUserSshConfig(ctx.session.user.id, input.configText);
        return { configText };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Invalid ssh config',
        });
      }
    }),
  sshKeys: hostProcedure.query(async ({ ctx }) => ({
    keys: await listSshKeys(ctx.session.user.id),
  })),
  generateSshKey: hostProcedure
    .input(z.object({ name: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return await generateSshKey(ctx.session.user.id, input.name);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Key generation failed',
        });
      }
    }),
  deleteSshKey: hostProcedure
    .input(z.object({ name: z.string().min(1).max(64) }))
    .mutation(async ({ ctx, input }) => {
      try {
        return { deleted: await deleteSshKey(ctx.session.user.id, input.name) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Key deletion failed',
        });
      }
    }),
  forwardStart: hostProcedure
    .input(
      z.object({
        hostId: z.number().int().positive(),
        localPort: z.number().int().min(1024).max(65535),
        remoteHost: z.string().min(1).max(255).default('127.0.0.1'),
        remotePort: z.number().int().min(1).max(65535),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const host = await ownedHost(ctx.session.user.id, input.hostId);
      return startPortForward(
        ctx.session.user.id,
        host,
        input.localPort,
        input.remoteHost,
        input.remotePort,
      );
    }),
  forwardStop: hostProcedure
    .input(z.object({ id: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => ({ ok: stopPortForward(ctx.session.user.id, input.id) })),
  forwardList: hostProcedure.query(async ({ ctx }) => listPortForwards(ctx.session.user.id)),
});
