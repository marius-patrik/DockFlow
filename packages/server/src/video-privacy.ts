import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { videoLibraryItems } from '@dockflow/client/db/schema';
import { ratingLocked } from '@dockflow/client/lib/rating-locked';
import { redactStreamUrl } from '@dockflow/client/lib/redact-stream-url';
import { streamUrlHasCredentials } from '@dockflow/client/lib/stream-url-has-credentials';
import { VIDEO_PRIVACY_CATALOGUE } from '@dockflow/client/lib/video-privacy';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Video slice 25 (parity §28): privacy & safety procedures. The
 * parental PIN is stored only as a salted SHA-256 in a per-account
 * file under data/video-privacy/; it is never returned. Watch-history
 * clearing touches only the caller's library rows. Auto-MCP.
 */

function pinFile(userId: string): string {
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(process.cwd(), 'data', 'video-privacy', `${safe}.json`);
}

interface PinRecord {
  salt: string;
  hash: string;
}

async function readPin(userId: string): Promise<PinRecord | null> {
  try {
    const parsed = JSON.parse(await readFile(pinFile(userId), 'utf8')) as Partial<PinRecord>;
    if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return { salt: parsed.salt, hash: parsed.hash };
    }
    return null;
  } catch (error) {
    ignoreCaughtError(
      'read pin in video privacy',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  }
}

function hashPin(salt: string, pin: string): string {
  return createHash('sha256').update(`${salt}:${pin}`).digest('hex');
}

const pinInput = z.object({ pin: z.string().regex(/^\d{4,8}$/, 'PIN is 4-8 digits') });

export const videoPrivacyProcedures = {
  privacyStatus: protectedProcedure.query(() => ({
    telemetry: 'none',
    historyScope: 'per-account library rows + local recents; clearable',
    ssrfGuard:
      'assertUpstreamUrlAllowed: metadata/link-local/loopback always blocked, private ranges host-gated, redirects re-checked',
    hostGated: ['local files', 'recording', 'convert output', 'stream-out', 'DLNA serve'],
    isolation: 'library/history/playlists/bookmarks/jobs keyed by userId',
    pipelineCaps: 'ffmpeg/ffprobe subprocess timeout kill + bounded output, per-job isolation',
    catalogue: VIDEO_PRIVACY_CATALOGUE,
  })),
  redactStreamUrl: protectedProcedure
    .input(z.object({ url: z.string().max(4096) }))
    .mutation(({ input }) => ({
      redacted: redactStreamUrl(input.url),
      hadCredentials: streamUrlHasCredentials(input.url),
    })),
  clearWatchHistory: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .update(videoLibraryItems)
      .set({ positionSec: 0, playCount: 0, watched: false, lastPlayedAt: null })
      .where(eq(videoLibraryItems.userId, ctx.session.user.id))
      .returning({ id: videoLibraryItems.id });
    return { cleared: rows.length };
  }),
  parentalPinStatus: protectedProcedure.query(async ({ ctx }) => ({
    pinSet: (await readPin(ctx.session.user.id)) !== null,
  })),
  parentalPinSet: protectedProcedure.input(pinInput).mutation(async ({ ctx, input }) => {
    const salt = randomBytes(16).toString('hex');
    const file = pinFile(ctx.session.user.id);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ salt, hash: hashPin(salt, input.pin) }), 'utf8');
    return { pinSet: true };
  }),
  parentalPinVerify: protectedProcedure.input(pinInput).mutation(async ({ ctx, input }) => {
    const record = await readPin(ctx.session.user.id);
    if (!record) return { verified: false, pinSet: false };
    const candidate = Buffer.from(hashPin(record.salt, input.pin), 'hex');
    const expected = Buffer.from(record.hash, 'hex');
    const verified = candidate.length === expected.length && timingSafeEqual(candidate, expected);
    return { verified, pinSet: true };
  }),
  parentalPinClear: protectedProcedure.input(pinInput).mutation(async ({ ctx, input }) => {
    const record = await readPin(ctx.session.user.id);
    if (record && hashPin(record.salt, input.pin) !== record.hash) {
      return { cleared: false, reason: 'PIN does not match' };
    }
    await rm(pinFile(ctx.session.user.id), { force: true });
    return { cleared: true, reason: null };
  }),
  ratingCheck: protectedProcedure
    .input(
      z.object({
        rating: z.string().max(40).nullable().default(null),
        cap: z.enum(['off', 'g', 'pg', 'pg13', 'r']).default('off'),
        pinVerified: z.boolean().default(false),
      }),
    )
    .query(({ input }) => ({
      locked: ratingLocked(input.rating, input.cap, input.pinVerified),
    })),
};
