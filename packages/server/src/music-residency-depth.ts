import { musicTracks } from '@dockflow/client/db/schema';
import { clientSourceCapability } from '@dockflow/client/lib/client-source-capability';
import { clientStateRef } from '@dockflow/client/lib/client-state-ref';
import { copyMovePlan } from '@dockflow/client/lib/copy-move-plan';
import { deleteCopyPlan } from '@dockflow/client/lib/delete-copy-plan';
import { deviceRegistryFromTracks } from '@dockflow/client/lib/device-registry-from-tracks';
import { locationsForTrack } from '@dockflow/client/lib/locations-for-track';
import { CLIENT_STATE_REF_PROVIDER } from '@dockflow/client/lib/music-residency';
import { planClientManifestSync } from '@dockflow/client/lib/plan-client-manifest-sync';
import { recoveryActionsFor } from '@dockflow/client/lib/recovery-actions-for';
import { resolvePlaybackLocation } from '@dockflow/client/lib/resolve-playback-location';
import { validateClientRelPath } from '@dockflow/client/lib/validate-client-rel-path';
import { withClientStateRef } from '@dockflow/client/lib/with-client-state-ref';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music library residency depth (slice 44, contract
 * .agents/notes/plans/music-residency-depth.md): client-device folder
 * manifest sync, per-device source registry, recovery actions and
 * copy/move + delete-copy plans. Owner-scoped; absolute client
 * paths are refused, removed files are marked missing, never
 * deleted.
 */

const manifestInput = z.array(z.unknown()).max(20000);
const kindInput = z.enum(['client', 'server', 'remote', 'relay', 'youtube']);

export const musicResidencyDepthProcedures = {
  residencyDepthCatalogue: protectedProcedure.query(() => ({
    capabilityModes: ['file-system-access', 'directory-input', 'tauri'],
    clientStateProvider: CLIENT_STATE_REF_PROVIDER,
    status: {
      fileSystemAccessPicker: 'live',
      handlePersistence: 'live',
      permissionRegrant: 'live',
      directoryInputFallback: 'live',
      tauriNativeSource: 'pending',
      relayTransport: 'pending',
      copyMoveExecution: 'pending',
      shellPlayback: 'pending',
    },
  })),
  clientSourceCapability: protectedProcedure
    .input(
      z.object({
        hasDirectoryPicker: z.boolean().optional(),
        hasIndexedDb: z.boolean().optional(),
        isTauri: z.boolean().optional(),
      }),
    )
    .query(({ input }) => clientSourceCapability(input)),
  clientSourceSync: protectedProcedure
    .input(
      z.object({
        deviceId: z.string().min(1).max(128),
        deviceName: z.string().max(128).optional(),
        sourceName: z.string().min(1).max(200),
        previous: manifestInput,
        current: manifestInput,
        markMissing: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const sourceCheck = validateClientRelPath(input.sourceName);
      if (!sourceCheck.ok)
        throw new TRPCError({ code: 'BAD_REQUEST', message: sourceCheck.reason });
      const sourceName = sourceCheck.path;
      const plan = planClientManifestSync(input.previous, input.current, {
        markMissing: input.markMissing,
      });
      const db = requireDb();
      const userId = ctx.session.user.id;
      const existing = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.userId, userId), eq(musicTracks.residency, 'client')));
      const byLocation = new Map(existing.map((track) => [track.location ?? '', track]));
      const now = new Date().toISOString();
      const stateFor = (state: 'present' | 'missing') => ({
        state,
        deviceId: input.deviceId,
        deviceName: input.deviceName ?? '',
        sourceName,
        lastSeenAt: now,
      });
      const registeredIds: number[] = [];
      let updated = 0;
      let markedMissing = 0;
      let restored = 0;
      for (const entry of plan.register) {
        const rel = validateClientRelPath(entry.relPath);
        if (!rel.ok) continue;
        const location = `${sourceName}/${rel.path}`;
        const known = byLocation.get(location);
        if (known) {
          if (clientStateRef(known.externalRefs)?.state === 'missing') restored += 1;
          await db
            .update(musicTracks)
            .set({
              sizeBytes: entry.sizeBytes,
              externalRefs: withClientStateRef(known.externalRefs, stateFor('present')),
            })
            .where(and(eq(musicTracks.id, known.id), eq(musicTracks.userId, userId)));
          continue;
        }
        const [row] = await db
          .insert(musicTracks)
          .values({
            userId,
            title: entry.title,
            artist: entry.artist,
            album: entry.album,
            trackNo: entry.trackNo,
            residency: 'client',
            location,
            format: entry.format || null,
            sizeBytes: entry.sizeBytes,
            source: 'client-device',
            externalRefs: withClientStateRef([], stateFor('present')),
          })
          .returning({ id: musicTracks.id });
        if (row) registeredIds.push(row.id);
      }
      for (const entry of plan.update) {
        const rel = validateClientRelPath(entry.relPath);
        if (!rel.ok) continue;
        const known = byLocation.get(`${sourceName}/${rel.path}`);
        if (!known) continue;
        await db
          .update(musicTracks)
          .set({
            sizeBytes: entry.sizeBytes,
            externalRefs: withClientStateRef(known.externalRefs, stateFor('present')),
          })
          .where(and(eq(musicTracks.id, known.id), eq(musicTracks.userId, userId)));
        updated += 1;
      }
      for (const entry of plan.markMissing) {
        const rel = validateClientRelPath(entry.relPath);
        if (!rel.ok) continue;
        const known = byLocation.get(`${sourceName}/${rel.path}`);
        if (!known || clientStateRef(known.externalRefs)?.state === 'missing') continue;
        await db
          .update(musicTracks)
          .set({ externalRefs: withClientStateRef(known.externalRefs, stateFor('missing')) })
          .where(and(eq(musicTracks.id, known.id), eq(musicTracks.userId, userId)));
        markedMissing += 1;
      }
      return {
        registered: registeredIds.length,
        registeredIds,
        updated,
        markedMissing,
        restored,
        unchanged: plan.unchanged,
        skippedNonAudio: plan.skippedNonAudio,
      };
    }),
  deviceSources: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const tracks = await db
      .select()
      .from(musicTracks)
      .where(eq(musicTracks.userId, ctx.session.user.id));
    return { sources: deviceRegistryFromTracks(tracks) };
  }),
  residencyRecovery: protectedProcedure
    .input(z.object({ id: z.number().int(), deviceId: z.string().max(128).optional() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [track] = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.id, input.id), eq(musicTracks.userId, ctx.session.user.id)));
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      const locations = locationsForTrack(track);
      const resolution = resolvePlaybackLocation(locations, { deviceId: input.deviceId });
      return {
        playableHere: resolution.winner !== null,
        locations: locations.map((location) => ({
          location,
          actions: recoveryActionsFor({
            kind: location.kind,
            availability: location.availability,
            hasOtherPlayableCopy:
              resolution.winner !== null && resolution.winner.id !== location.id,
          }),
        })),
      };
    }),
  copyMovePlan: protectedProcedure
    .input(
      z.object({
        fromKind: kindInput,
        toKind: kindInput,
        sizeBytes: z.number().int().min(0).nullable().optional(),
        serverBytes: z.number().int().min(0).nullable().optional(),
        quotaBytes: z.number().int().min(0).nullable().optional(),
        deviceOnline: z.boolean().optional(),
      }),
    )
    .query(({ input }) => copyMovePlan(input)),
  deleteCopyPlan: protectedProcedure
    .input(
      z.object({
        kind: kindInput,
        copyCount: z.number().int().min(0).max(1000),
        confirmed: z.boolean().optional(),
      }),
    )
    .query(({ input }) => deleteCopyPlan(input)),
};
