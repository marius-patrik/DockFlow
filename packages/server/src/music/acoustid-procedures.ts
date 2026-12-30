import path from 'node:path';
import { musicTracks } from '@dockflow/client/db/schema';
import { parseAcoustIdResponse } from '@dockflow/plugin-keychain/functions/service-keys/parse-acoustid-response';
import { parseFpcalcOutput } from '@dockflow/plugin-keychain/functions/service-keys/parse-fpcalc-output';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicTracks } from '../db/schema';
import { fetchUpstream } from '../fetch-upstream';
import { getServiceKey } from '../keychain/get-service-key';
import { protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { OBJECTS_DIR } from './music-store-constants';
import { runCommand } from './run-command';

/**
 * Chromaprint/AcoustID identification (.agents/notes/plans/
 * service-keys.md): fingerprint a server-resident track with fpcalc,
 * look it up at AcoustID with the account's key from Keychain service
 * keys (ACOUSTID_API_KEY env fallback for the host). Every missing
 * piece is a named error with the fix; matches return with scores
 * for the metadata view / auto-tag flow. Auto-MCP via music.*.
 */

function fpcalcBin(): string {
  return process.env.DOCKFLOW_FPCALC || 'fpcalc';
}

export const acoustidProcedures = {
  identifyTrack: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const db = requireDb();
      const [track] = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.userId, userId), eq(musicTracks.id, input.id)))
        .limit(1);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      const resolved = track.location ? path.resolve(track.location) : null;
      if (
        track.residency !== 'server' ||
        !resolved ||
        !resolved.startsWith(`${path.resolve(OBJECTS_DIR)}${path.sep}`)
      ) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message:
            'Only server-resident tracks can be fingerprinted — move this track to the server first.',
        });
      }
      const stored = await getServiceKey(userId, 'acoustid');
      const apiKey = stored?.value || process.env.ACOUSTID_API_KEY?.trim() || null;
      if (!apiKey) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message:
            'No AcoustID key saved — add your free key in Keychain → Service keys (acoustid.org), then identify again.',
        });
      }
      let fingerprint: { durationSec: number; fingerprint: string };
      try {
        const result = await runCommand([fpcalcBin(), '-json', resolved], 60_000);
        if (result.code !== 0) {
          throw new Error(result.stderr.trim().slice(0, 200) || `fpcalc exited ${result.code}`);
        }
        fingerprint = parseFpcalcOutput(result.stdout);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message: /ENOENT|not found|No such file/i.test(message)
            ? `Chromaprint fpcalc is not available on the server (looked for ${fpcalcBin()}). Install chromaprint or set DOCKFLOW_FPCALC.`
            : message,
        });
      }
      const params = new URLSearchParams({
        client: apiKey,
        duration: String(fingerprint.durationSec),
        fingerprint: fingerprint.fingerprint,
        meta: 'recordings+releasegroups',
      });
      const response = await fetchUpstream('https://api.acoustid.org/v2/lookup', {
        method: 'POST',
        headers: [['content-type', 'application/x-www-form-urlencoded']] as [string, string][],
        body: new TextEncoder().encode(params.toString()),
        maxBytes: 1024 * 1024,
        timeoutMs: 20_000,
      }).catch((error: unknown) => {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `AcoustID lookup failed: ${error instanceof Error ? error.message : 'network error'}`,
        });
      });
      let payload: unknown;
      try {
        payload = JSON.parse(Buffer.from(response.body).toString('utf8'));
      } catch {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `AcoustID returned an unreadable response (${response.status}).`,
        });
      }
      try {
        const matches = parseAcoustIdResponse(payload);
        return { durationSec: fingerprint.durationSec, matches };
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: error instanceof Error ? error.message : 'AcoustID lookup failed',
        });
      }
    }),
};
