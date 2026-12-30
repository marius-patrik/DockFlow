import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isTailscaleVersionOutput } from '@dockflow/plugin-remote/functions/tailscale/is-tailscale-version-output';
import { keyExpiryState } from '@dockflow/plugin-remote/functions/tailscale/key-expiry-state';
import { parseBugReport } from '@dockflow/plugin-remote/functions/tailscale/parse-bug-report';
import { parseCidrRouteList } from '@dockflow/plugin-remote/functions/tailscale/parse-cidr-route-list';
import { parseDnsStatus } from '@dockflow/plugin-remote/functions/tailscale/parse-dns-status';
import { parseNetcheck } from '@dockflow/plugin-remote/functions/tailscale/parse-netcheck';
import { parseServeStatus } from '@dockflow/plugin-remote/functions/tailscale/parse-serve-status';
import { parseTaildropWaiting } from '@dockflow/plugin-remote/functions/tailscale/parse-taildrop-waiting';
import { parseTailscaleAccounts } from '@dockflow/plugin-remote/functions/tailscale/parse-tailscale-accounts';
import { parseTailscaleLockStatus } from '@dockflow/plugin-remote/functions/tailscale/parse-tailscale-lock-status';
import { parseTailscaleStatus } from '@dockflow/plugin-remote/functions/tailscale/parse-tailscale-status';
import { parseTailscaleUpdateCheck } from '@dockflow/plugin-remote/functions/tailscale/parse-update-check';
import { parseWhois } from '@dockflow/plugin-remote/functions/tailscale/parse-whois';
import { resolveTailscaleUpdateAction } from '@dockflow/plugin-remote/functions/tailscale/resolve-update-action';
import { tailscaleShareUrl } from '@dockflow/plugin-remote/functions/tailscale/tailscale-share-url';
import {
  EMPTY_TAILSCALE_STATUS,
  type TailscaleStatus,
} from '@dockflow/plugin-remote/functions/tailscale-types';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { sshHosts } from './db/schema';
import { decryptPassword } from './db-drivers/decrypt-password';
import { encryptPassword } from './db-drivers/encrypt-password';
import { hostProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { DEV_CLIENT_PORT, resolveServeTargetPort } from './resolve-server-config';
import { daemonInfo } from './tailscale/daemon-info';
import { findTailscaleBinary } from './tailscale/find-tailscale-binary';
import { installManagedTailscale } from './tailscale/install';
import { runTailscaleCli } from './tailscale/run-tailscale-cli';
import { startTailscaleLogin } from './tailscale/start-tailscale-login';
import { stopManagedTailscaleDaemons } from './tailscale/stop-managed-tailscale-daemons';
import { tailscaleUserDir } from './tailscale/tailscale-user-dir';

/**
 * Remote: managed Tailscale client + peer→SSH-host bridge
 * (.agents/requirements/remote-tailscale.md, ADR-0032). SSH host CRUD stays in
 * hosts.*; the Remote panel presents both. Host-access gated,
 * auto-projected as MCP tools.
 */

interface RemoteConfig {
  authKeyEncrypted?: string;
  hostname?: string;
  serveHttpsPort?: number | undefined;
  serveTargetPort?: number | undefined;
}

async function readConfig(userId: string): Promise<RemoteConfig> {
  try {
    return JSON.parse(
      await readFile(path.join(tailscaleUserDir(userId), 'config.json'), 'utf8'),
    ) as RemoteConfig;
  } catch (error) {
    ignoreCaughtError(
      'read config in remote',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return {};
  }
}

async function writeConfig(userId: string, config: RemoteConfig): Promise<void> {
  const dir = tailscaleUserDir(userId);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await writeFile(path.join(dir, 'config.json'), JSON.stringify(config), { mode: 0o600 });
}

function serveTarget(port?: number): string {
  return (
    process.env.DOCKFLOW_SERVE_TARGET ??
    `http://127.0.0.1:${resolveServeTargetPort(process.env, port)}`
  );
}

async function status(userId: string): Promise<TailscaleStatus> {
  const binary = findTailscaleBinary();
  if (!binary) {
    return {
      ...EMPTY_TAILSCALE_STATUS,
      note: 'Tailscale is not installed yet. Install the managed client or install Tailscale on this machine.',
    };
  }
  const version = await runTailscaleCli(userId, ['version'], 10_000);
  if (version.exitCode !== 0 || !isTailscaleVersionOutput(version.stdout)) {
    // A same-named unrelated command on PATH is not the Tailscale
    // client: report unavailable instead of driving it and surfacing
    // its raw usage errors as node status.
    return {
      ...EMPTY_TAILSCALE_STATUS,
      note: 'The tailscale command on this machine is not the Tailscale client. Install the managed client or install Tailscale on this machine.',
    };
  }
  const versionText = version.stdout.trim().split('\n')[0] || null;
  const raw = await runTailscaleCli(userId, ['status', '--json'], 15_000);
  let parsed: TailscaleStatus;
  try {
    parsed = parseTailscaleStatus(JSON.parse(raw.stdout));
  } catch {
    return {
      ...EMPTY_TAILSCALE_STATUS,
      available: true,
      mode: binary.mode,
      version: versionText,
      note: raw.stderr.trim() || 'The Tailscale daemon is not answering yet. Connect to start it.',
    };
  }
  const serveRaw = await runTailscaleCli(userId, ['serve', 'status', '--json'], 10_000);
  let serve: ReturnType<typeof parseServeStatus> = { serve: false, funnel: false, mappings: [] };
  try {
    serve = parseServeStatus(JSON.parse(serveRaw.stdout || '{}'));
  } catch {
    // Older CLIs: serve status unavailable, flags stay false.
  }
  const config = await readConfig(userId);
  const daemon = daemonInfo(userId);
  const expiry = keyExpiryState(parsed.keyExpiry);
  return {
    ...parsed,
    daemonRestarts: daemon.restarts,
    daemonUptimeMs: daemon.uptimeMs,
    socks5: binary.mode === 'managed' ? daemon.socks5 : null,
    keyExpiryState: expiry.state,
    keyExpiryDaysLeft: expiry.daysLeft,
    mode: binary.mode,
    version: versionText,
    serveEnabled: serve.serve,
    funnelEnabled: serve.funnel,
    serveMappings: serve.mappings,
    shareUrl: serve.serve ? tailscaleShareUrl(parsed.self, config.serveHttpsPort ?? 443) : null,
    note:
      binary.mode === 'managed'
        ? 'Managed userspace node: serve, peers and outbound tailnet access work without root. Host-wide exit-node/subnet routing needs a system Tailscale install.'
        : null,
  };
}

function cliError(result: { stderr: string; stdout: string; exitCode: number }): TRPCError {
  return new TRPCError({
    code: 'BAD_REQUEST',
    message: result.stderr.trim() || result.stdout.trim() || `tailscale exited ${result.exitCode}`,
  });
}

const upInput = z.object({
  authKey: z.string().min(10).max(200).optional(),
  hostname: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,62}$/)
    .optional(),
  loginServer: z.string().url().max(300).optional(),
  acceptRoutes: z.boolean().optional(),
  acceptDns: z.boolean().optional(),
  advertiseRoutes: z.array(z.string().max(50)).max(20).optional(),
  advertiseExitNode: z.boolean().optional(),
  ssh: z.boolean().optional(),
});

function upArgs(input: z.infer<typeof upInput>, authKey?: string): string[] {
  const args = ['up', '--timeout=60s'];
  if (authKey) args.push(`--authkey=${authKey}`);
  if (input.hostname) args.push(`--hostname=${input.hostname}`);
  if (input.loginServer) args.push(`--login-server=${input.loginServer}`);
  if (input.acceptRoutes !== undefined) args.push(`--accept-routes=${input.acceptRoutes}`);
  if (input.acceptDns !== undefined) args.push(`--accept-dns=${input.acceptDns}`);
  if (input.advertiseRoutes?.length)
    args.push(`--advertise-routes=${input.advertiseRoutes.join(',')}`);
  if (input.advertiseExitNode !== undefined)
    args.push(`--advertise-exit-node=${input.advertiseExitNode}`);
  if (input.ssh !== undefined) args.push(`--ssh=${input.ssh}`);
  return args;
}

export const remoteRouter = t.router({
  tailscaleStatus: hostProcedure.query(async ({ ctx }) => status(ctx.session.user.id)),
  tailscaleInstall: hostProcedure.mutation(async ({ ctx }) => {
    try {
      const { version } = await installManagedTailscale();
      await stopManagedTailscaleDaemons();
      return { version, status: await status(ctx.session.user.id) };
    } catch (error) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: error instanceof Error ? error.message : 'Install failed',
      });
    }
  }),
  tailscaleUp: hostProcedure.input(upInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const config = await readConfig(userId);
    let authKey = input.authKey;
    if (authKey) {
      config.authKeyEncrypted = encryptPassword(authKey);
      if (input.hostname) config.hostname = input.hostname;
      await writeConfig(userId, config);
    } else if (config.authKeyEncrypted) {
      try {
        authKey = decryptPassword(config.authKeyEncrypted);
      } catch (error) {
        ignoreCaughtError(
          'tailscale up in remote',
          error,
          'malformed or absent input is an expected validation outcome',
        );
        authKey = undefined;
      }
    }
    if (input.advertiseRoutes && parseCidrRouteList(input.advertiseRoutes.join(',')) === null) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid subnet route CIDR' });
    }
    const result = await runTailscaleCli(userId, upArgs(input, authKey), 90_000);
    const current = await status(userId);
    if (result.exitCode !== 0 && !current.loggedIn && !current.authUrl) throw cliError(result);
    return current;
  }),
  tailscaleLoginUrl: hostProcedure
    .input(upInput.omit({ authKey: true }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      await startTailscaleLogin(userId, upArgs(input));
      for (let attempt = 0; attempt < 30; attempt++) {
        await Bun.sleep(500);
        const current = await status(userId);
        if (current.authUrl || current.loggedIn) return current;
      }
      return status(userId);
    }),
  tailscaleDown: hostProcedure.mutation(async ({ ctx }) => {
    const result = await runTailscaleCli(ctx.session.user.id, ['down']);
    if (result.exitCode !== 0) throw cliError(result);
    return status(ctx.session.user.id);
  }),
  tailscaleLogout: hostProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const result = await runTailscaleCli(userId, ['logout']);
    if (result.exitCode !== 0) throw cliError(result);
    const config = await readConfig(userId);
    delete config.authKeyEncrypted;
    await writeConfig(userId, config);
    return status(userId);
  }),
  tailscaleServe: hostProcedure
    .input(
      z.object({
        enabled: z.boolean(),
        httpsPort: z.number().int().min(1).max(65535).default(443),
        targetPort: z.number().int().min(1).max(65535).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const result = input.enabled
        ? await runTailscaleCli(userId, [
            'serve',
            '--bg',
            `--https=${input.httpsPort}`,
            serveTarget(input.targetPort),
          ])
        : await runTailscaleCli(userId, ['serve', 'reset']);
      if (result.exitCode !== 0) throw cliError(result);
      const config = await readConfig(userId);
      config.serveHttpsPort = input.httpsPort;
      config.serveTargetPort = input.targetPort;
      await writeConfig(userId, config);
      return status(userId);
    }),
  tailscaleFunnel: hostProcedure
    .input(
      z.object({
        enabled: z.boolean(),
        httpsPort: z.union([z.literal(443), z.literal(8443), z.literal(10000)]).default(443),
        targetPort: z.number().int().min(1).max(65535).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const result = input.enabled
        ? await runTailscaleCli(userId, [
            'funnel',
            '--bg',
            `--https=${input.httpsPort}`,
            serveTarget(input.targetPort),
          ])
        : await runTailscaleCli(userId, ['funnel', 'reset']);
      if (result.exitCode !== 0) throw cliError(result);
      return status(userId);
    }),
  tailscalePing: hostProcedure
    .input(
      z.object({
        target: z
          .string()
          .min(1)
          .max(255)
          .regex(/^[A-Za-z0-9._:-]+$/),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await runTailscaleCli(
        ctx.session.user.id,
        ['ping', '--c=3', '--timeout=5s', input.target],
        30_000,
      );
      return {
        ok: result.exitCode === 0,
        output: (result.stdout || result.stderr).trim(),
      };
    }),
  tailscaleSetExitNode: hostProcedure
    .input(
      z.object({
        exitNode: z.string().max(255).nullable(),
        allowLanAccess: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const args = ['set', `--exit-node=${input.exitNode ?? ''}`];
      if (input.allowLanAccess !== undefined)
        args.push(`--exit-node-allow-lan-access=${input.allowLanAccess}`);
      const result = await runTailscaleCli(ctx.session.user.id, args);
      if (result.exitCode !== 0) throw cliError(result);
      return status(ctx.session.user.id);
    }),
  tailscalePrefs: hostProcedure
    .input(
      z.object({
        acceptRoutes: z.boolean().optional(),
        acceptDns: z.boolean().optional(),
        shieldsUp: z.boolean().optional(),
        ssh: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const args = ['set'];
      if (input.acceptRoutes !== undefined) args.push(`--accept-routes=${input.acceptRoutes}`);
      if (input.acceptDns !== undefined) args.push(`--accept-dns=${input.acceptDns}`);
      if (input.shieldsUp !== undefined) args.push(`--shields-up=${input.shieldsUp}`);
      if (input.ssh !== undefined) args.push(`--ssh=${input.ssh}`);
      const result = await runTailscaleCli(ctx.session.user.id, args);
      if (result.exitCode !== 0) throw cliError(result);
      return status(ctx.session.user.id);
    }),

  tailscaleSetRoutes: hostProcedure
    .input(z.object({ routes: z.array(z.string().max(50)).max(20) }))
    .mutation(async ({ ctx, input }) => {
      const routes = parseCidrRouteList(input.routes.join(','));
      if (routes === null) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid subnet route CIDR' });
      }
      const result = await runTailscaleCli(ctx.session.user.id, [
        'set',
        `--advertise-routes=${routes.join(',')}`,
      ]);
      if (result.exitCode !== 0) throw cliError(result);
      return status(ctx.session.user.id);
    }),
  tailscaleAdvertiseExitNode: hostProcedure
    .input(z.object({ enabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const result = await runTailscaleCli(ctx.session.user.id, [
        'set',
        `--advertise-exit-node=${input.enabled}`,
      ]);
      if (result.exitCode !== 0) throw cliError(result);
      return status(ctx.session.user.id);
    }),
  tailscaleDnsStatus: hostProcedure.mutation(async ({ ctx }) => {
    const result = await runTailscaleCli(ctx.session.user.id, ['dns', 'status'], 30_000);
    return {
      ok: result.exitCode === 0,
      dns: parseDnsStatus(result.stdout || result.stderr),
    };
  }),
  tailscaleServeMapping: hostProcedure
    .input(
      z.object({
        enabled: z.boolean(),
        httpsPort: z.number().int().min(1).max(65535),
        targetPort: z.number().int().min(1).max(65535).optional(),
        path: z
          .string()
          .max(200)
          .regex(/^\/[A-Za-z0-9._~/-]*$/)
          .default('/'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const args = input.enabled
        ? [
            'serve',
            '--bg',
            `--https=${input.httpsPort}`,
            `--set-path=${input.path}`,
            `http://127.0.0.1:${input.targetPort ?? DEV_CLIENT_PORT}`,
          ]
        : ['serve', `--https=${input.httpsPort}`, `--set-path=${input.path}`, 'off'];
      const result = await runTailscaleCli(userId, args);
      if (result.exitCode !== 0) throw cliError(result);
      return status(userId);
    }),
  tailscaleNetcheck: hostProcedure.mutation(async ({ ctx }) => {
    const result = await runTailscaleCli(ctx.session.user.id, ['netcheck'], 60_000);
    return { ok: result.exitCode === 0, report: parseNetcheck(result.stdout || result.stderr) };
  }),
  tailscaleWhois: hostProcedure
    .input(
      z.object({
        target: z
          .string()
          .min(1)
          .max(255)
          .regex(/^[A-Za-z0-9._:-]+$/),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await runTailscaleCli(
        ctx.session.user.id,
        ['whois', '--json', input.target],
        30_000,
      );
      if (result.exitCode !== 0) throw cliError(result);
      return parseWhois(result.stdout);
    }),
  taildropSend: hostProcedure
    .input(
      z.object({
        target: z
          .string()
          .min(1)
          .max(255)
          .regex(/^[A-Za-z0-9._:-]+$/),
        name: z
          .string()
          .min(1)
          .max(200)
          .regex(/^[^/\\]+$/),
        contentBase64: z.string().max(14_000_000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const dir = path.join(tailscaleUserDir(userId), 'taildrop-out');
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const file = path.join(dir, input.name);
      await writeFile(file, Buffer.from(input.contentBase64, 'base64'), { mode: 0o600 });
      const result = await runTailscaleCli(
        userId,
        ['file', 'cp', file, `${input.target}:`],
        120_000,
      );
      if (result.exitCode !== 0) throw cliError(result);
      return { ok: true, name: input.name };
    }),
  taildropWaiting: hostProcedure.query(async ({ ctx }) => {
    const result = await runTailscaleCli(
      ctx.session.user.id,
      ['file', 'get', '--wait=false', '--verbose', tailscaleUserDir(ctx.session.user.id)],
      30_000,
    );
    return {
      files: parseTaildropWaiting(result.stdout || result.stderr),
      output: (result.stdout || result.stderr).trim().slice(0, 2000),
    };
  }),
  taildropReceive: hostProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const dir = path.join(tailscaleUserDir(userId), 'taildrop-in');
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const before = new Set(
      await readdir(dir).catch((error: unknown) => {
        ignoreCaughtError(
          'taildrop receive in remote',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return [];
      }),
    );
    const result = await runTailscaleCli(userId, ['file', 'get', dir], 60_000);
    const received = [];
    for (const name of await readdir(dir).catch((error: unknown) => {
      ignoreCaughtError(
        'before in remote',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return [];
    })) {
      if (!before.has(name)) received.push({ name, size: (await stat(path.join(dir, name))).size });
    }
    return {
      ok: result.exitCode === 0,
      received,
      output: (result.stdout || result.stderr).trim().slice(0, 2000),
    };
  }),
  tailscaleAccounts: hostProcedure.query(async ({ ctx }) => {
    const result = await runTailscaleCli(ctx.session.user.id, ['switch', '--list'], 30_000);
    return {
      ok: result.exitCode === 0,
      accounts: parseTailscaleAccounts(result.stdout),
      output: (result.stdout || result.stderr).trim().slice(0, 2000),
    };
  }),
  tailscaleSwitchAccount: hostProcedure
    .input(
      z.object({
        id: z
          .string()
          .min(1)
          .max(80)
          .regex(/^[A-Za-z0-9_-]+$/),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const result = await runTailscaleCli(ctx.session.user.id, ['switch', input.id], 60_000);
      if (result.exitCode !== 0) throw cliError(result);
      return status(ctx.session.user.id);
    }),
  tailscaleLockStatus: hostProcedure.mutation(async ({ ctx }) => {
    const result = await runTailscaleCli(ctx.session.user.id, ['lock', 'status'], 30_000);
    return {
      ok: result.exitCode === 0,
      lock: parseTailscaleLockStatus(result.stdout || result.stderr),
    };
  }),
  tailscaleBugReport: hostProcedure.mutation(async ({ ctx }) => {
    const result = await runTailscaleCli(ctx.session.user.id, ['bugreport'], 60_000);
    if (result.exitCode !== 0) throw cliError(result);
    return {
      ...parseBugReport(result.stdout || result.stderr),
      output: result.stdout.trim().slice(0, 2000),
    };
  }),
  tailscaleUpdateCheck: hostProcedure.mutation(async ({ ctx }) => {
    // Dry-run only: reporting an available update never installs one;
    // applying is the separate explicit tailscaleUpdateApply action.
    const result = await runTailscaleCli(ctx.session.user.id, ['update', '--dry-run'], 60_000);
    const text = `${result.stdout}\n${result.stderr}`;
    return {
      ...parseTailscaleUpdateCheck(text),
      output: text.trim().slice(0, 2000),
    };
  }),
  tailscaleUpdateApply: hostProcedure.mutation(async ({ ctx }) => {
    // Explicit user action only (the check above stays dry-run):
    // managed installs re-download the latest checksum-verified
    // binaries, system installs run the CLI's own updater.
    const binary = findTailscaleBinary();
    const action = resolveTailscaleUpdateAction(binary?.mode ?? 'none');
    if (action === 'not-installed') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Tailscale is not installed yet. Install the managed client first.',
      });
    }
    if (action === 'managed-reinstall') {
      try {
        const { version } = await installManagedTailscale();
        // Running daemons still execute the old binary; stop them so
        // the status below (and the node) runs the updated one.
        await stopManagedTailscaleDaemons();
        return { action, version, status: await status(ctx.session.user.id) };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Update failed',
        });
      }
    }
    const result = await runTailscaleCli(ctx.session.user.id, ['update'], 180_000);
    if (result.exitCode !== 0) throw cliError(result);
    const current = await status(ctx.session.user.id);
    return { action, version: current.version, status: current };
  }),
  peerToSshHost: hostProcedure
    .input(
      z.object({
        name: z.string().min(1).max(80),
        hostname: z
          .string()
          .min(1)
          .max(255)
          .regex(/^[A-Za-z0-9._-]+$/),
        username: z.string().max(80).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const existing = await db
        .select()
        .from(sshHosts)
        .where(and(eq(sshHosts.userId, ctx.session.user.id), eq(sshHosts.hostname, input.hostname)))
        .limit(1);
      if (existing[0]) return { id: existing[0].id, created: false };
      const [row] = await db
        .insert(sshHosts)
        .values({
          userId: ctx.session.user.id,
          name: input.name,
          hostname: input.hostname,
          username: input.username ?? null,
          port: 22,
          source: 'tailscale',
        })
        .returning();
      return { id: row!.id, created: true };
    }),
});
