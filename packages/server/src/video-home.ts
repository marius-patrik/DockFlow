import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { videoLibraryItems } from '@dockflow/client/db/schema';
import { continueWatchingRow } from '@dockflow/client/lib/continue-watching-row';
import { storagePolicyPlan } from '@dockflow/client/lib/storage-policy-plan';
import type { PolicyEntry } from '@dockflow/client/lib/video-home';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { hostProcedure, protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Video slice 29 (parity §32): continue-watching home row (per-account
 * server state, same on every device surface) + storage prune
 * policies. Auto-MCP; cache-only deletion, outputs never touched.
 */
async function walk(dir: string, kind: PolicyEntry['kind'], prefix: string, out: PolicyEntry[]) {
  const items = await readdir(dir, { withFileTypes: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'walk in video home',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [];
  });
  for (const item of items) {
    if (out.length >= 5000) return;
    const rel = `${prefix}/${item.name}`;
    if (item.isDirectory()) await walk(path.join(dir, item.name), kind, rel, out);
    else if (item.isFile()) {
      const info = await stat(path.join(dir, item.name)).catch((error: unknown) => {
        ignoreCaughtError(
          'items in video home',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (info) out.push({ path: rel, kind, sizeBytes: info.size, modifiedMs: info.mtimeMs });
    }
  }
}
async function entries(): Promise<PolicyEntry[]> {
  const out: PolicyEntry[] = [];
  await walk(path.join(process.cwd(), 'data', 'video-cache'), 'cache', 'data/video-cache', out);
  await walk(path.join(process.cwd(), 'video-output'), 'output', 'video-output', out);
  return out;
}

export const videoHomeProcedures = {
  homeRow: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(48).default(24) }).default({ limit: 24 }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(videoLibraryItems)
        .where(eq(videoLibraryItems.userId, ctx.session.user.id));
      return {
        continueWatching: continueWatchingRow(
          rows.map((r) => ({
            ...r,
            lastPlayedAt: r.lastPlayedAt ? r.lastPlayedAt.toISOString() : null,
          })),
          input.limit,
        ),
      };
    }),
  homeRemove: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .update(videoLibraryItems)
        .set({ positionSec: 0 })
        .where(
          and(
            eq(videoLibraryItems.id, input.id),
            eq(videoLibraryItems.userId, ctx.session.user.id),
          ),
        );
      return { removed: true };
    }),
  storagePolicy: hostProcedure
    .input(
      z.object({
        maxAgeDays: z.number().int().min(0).max(3650).nullable().default(null),
        budgetBytes: z.number().int().min(0).nullable().default(null),
        dryRun: z.boolean().default(true),
      }),
    )
    .mutation(async ({ input }) => {
      const plan = storagePolicyPlan(
        await entries(),
        { maxAgeDays: input.maxAgeDays, budgetBytes: input.budgetBytes },
        Date.now(),
      );
      if (!input.dryRun)
        for (const entry of plan.delete) {
          if (!entry.path.startsWith('data/video-cache/')) continue;
          await rm(path.join(process.cwd(), entry.path), { force: true });
        }
      return {
        dryRun: input.dryRun,
        deleteCount: plan.delete.length,
        freedBytes: plan.freedBytes,
        remainingCacheBytes: plan.remainingCacheBytes,
        reasons: plan.reasons,
        paths: plan.delete.slice(0, 50).map((e) => e.path),
      };
    }),
};
