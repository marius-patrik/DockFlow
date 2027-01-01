import { randomUUID } from 'node:crypto';
import { diffClientManifest } from '@dockflow/client/lib/diff-client-manifest';
import { locationsForTrack } from '@dockflow/client/lib/locations-for-track';
import { matchesResidencyFilter } from '@dockflow/client/lib/matches-residency-filter';
import { planRelayStream } from '@dockflow/client/lib/music-relay';
import {
  LOCATION_KINDS,
  RESIDENCY_FILTERS,
  SOURCE_CAPABILITIES,
  type TrackLocation,
} from '@dockflow/client/lib/music-residency';
import { planChunkedUpload } from '@dockflow/client/lib/music-upload-plan-chunked-upload';
import { normalizeManifest } from '@dockflow/client/lib/normalize-manifest';
import { normalizeTrackLocation } from '@dockflow/client/lib/normalize-track-location';
import { residencyBadges } from '@dockflow/client/lib/residency-badges';
import { residencyUsage } from '@dockflow/client/lib/residency-usage';
import { resolvePlaybackLocation } from '@dockflow/client/lib/resolve-playback-location';
import { storedLocations } from '@dockflow/client/lib/stored-locations';
import { unifyLibraryRows } from '@dockflow/client/lib/unify-library-rows';
import { uploadProgress } from '@dockflow/client/lib/upload-progress';
import { withStoredLocations } from '@dockflow/client/lib/with-stored-locations';
import { planTagWriteback } from '@dockflow/plugin-music/functions/music-tag-writeback';
import { planTransientTranscode } from '@dockflow/plugin-music/functions/music-transient-transcode';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicTracks } from './db/schema';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music library residency (slice 34, contract
 * .agents/requirements/music-residency.md): track locations, playback
 * resolution, badges/filters, manifest diff and quota usage.
 * Owner-scoped; extra copies persist in external_refs.
 */

const contextInput = z
  .object({
    deviceId: z.string().max(128).optional(),
    serverReachable: z.boolean().optional(),
    preferLossless: z.boolean().optional(),
    maxBitrateKbps: z.number().int().min(32).max(10000).nullable().optional(),
  })
  .optional();

async function ownedTrack(userId: string, id: number) {
  const db = requireDb();
  const [track] = await db
    .select()
    .from(musicTracks)
    .where(and(eq(musicTracks.id, id), eq(musicTracks.userId, userId)));
  if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
  return track;
}

async function saveLocations(
  userId: string,
  track: Awaited<ReturnType<typeof ownedTrack>>,
  locations: TrackLocation[],
) {
  const db = requireDb();
  const externalRefs = withStoredLocations(track.externalRefs, locations);
  await db
    .update(musicTracks)
    .set({ externalRefs })
    .where(and(eq(musicTracks.id, track.id), eq(musicTracks.userId, userId)));
  return locationsForTrack({ ...track, externalRefs });
}

export const musicResidencyProcedures = {
  residencyCatalogue: protectedProcedure.query(() => ({
    kinds: LOCATION_KINDS,
    filters: RESIDENCY_FILTERS,
    capabilities: SOURCE_CAPABILITIES,
    resolverOrder: ['same-device client', 'server', 'remote', 'relay', 'youtube'],
    status: {
      fileSystemAccessPicker: 'live',
      tauriNativeSource: 'pending',
      resumableChunkedUpload: 'pending',
      relayTransport: 'pending',
      copyMoveExecution: 'pending',
    },
  })),
  residencySummary: protectedProcedure
    .input(
      z
        .object({
          quotaBytes: z.number().int().min(0).max(10_000_000_000_000).nullable().optional(),
          filter: z.enum(RESIDENCY_FILTERS as unknown as [string, ...string[]]).optional(),
          context: contextInput,
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const tracks = await db
        .select()
        .from(musicTracks)
        .where(eq(musicTracks.userId, ctx.session.user.id));
      const filter = (input?.filter ?? 'all') as (typeof RESIDENCY_FILTERS)[number];
      return {
        usage: residencyUsage(tracks, input?.quotaBytes ?? null, input?.context),
        tracks: tracks
          .map((track) => {
            const locations = locationsForTrack(track);
            return {
              id: track.id,
              title: track.title,
              artist: track.artist,
              album: track.album,
              badges: residencyBadges(locations, input?.context),
              locations,
            };
          })
          .filter((entry) => matchesResidencyFilter(entry.locations, filter, input?.context)),
      };
    }),
  residencyUnifiedRows: protectedProcedure
    .input(
      z
        .object({
          query: z.string().max(500).optional(),
          filter: z.enum(RESIDENCY_FILTERS as unknown as [string, ...string[]]).optional(),
          context: contextInput,
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const tracks = await db
        .select()
        .from(musicTracks)
        .where(eq(musicTracks.userId, ctx.session.user.id));
      const filter = (input?.filter ?? 'all') as (typeof RESIDENCY_FILTERS)[number];
      return {
        rows: unifyLibraryRows(tracks, input?.context, input?.query ?? '').filter((row) =>
          matchesResidencyFilter(row.locations, filter, input?.context),
        ),
      };
    }),
  trackLocations: protectedProcedure
    .input(z.object({ id: z.number().int(), context: contextInput }))
    .query(async ({ ctx, input }) => {
      const track = await ownedTrack(ctx.session.user.id, input.id);
      const locations = locationsForTrack(track);
      return {
        locations,
        badges: residencyBadges(locations, input.context),
        resolution: resolvePlaybackLocation(locations, input.context),
      };
    }),
  resolvePlayback: protectedProcedure
    .input(z.object({ id: z.number().int(), context: contextInput }))
    .query(async ({ ctx, input }) => {
      const track = await ownedTrack(ctx.session.user.id, input.id);
      return resolvePlaybackLocation(locationsForTrack(track), input.context);
    }),
  setPreferredLocation: protectedProcedure
    .input(z.object({ id: z.number().int(), locationId: z.string().min(1).max(128) }))
    .mutation(async ({ ctx, input }) => {
      const track = await ownedTrack(ctx.session.user.id, input.id);
      const locations = locationsForTrack(track);
      if (!locations.some((location) => location.id === input.locationId))
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Location not found' });
      // Preferred extra copy persists; preferring the primary clears extras.
      const next = storedLocations(track.externalRefs).map((location) => ({
        ...location,
        preferred: location.id === input.locationId,
      }));
      return { locations: await saveLocations(ctx.session.user.id, track, next) };
    }),
  addTrackLocation: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        location: z.object({
          kind: z.enum(LOCATION_KINDS as unknown as [string, ...string[]]),
          uri: z.string().min(1).max(4000),
          deviceId: z.string().max(128).optional(),
          deviceName: z.string().max(128).optional(),
          source: z.string().max(128).optional(),
          format: z.string().max(32).optional(),
          sizeBytes: z.number().int().min(0).optional(),
          bitrateKbps: z.number().int().min(1).max(10000).optional(),
          availability: z
            .enum(['available', 'offline', 'permission-needed', 'missing', 'unknown'])
            .optional(),
          hash: z.string().max(256).optional(),
        }),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const track = await ownedTrack(ctx.session.user.id, input.id);
      const location = normalizeTrackLocation(
        { ...input.location, id: randomUUID(), lastSeenAt: new Date().toISOString() },
        randomUUID(),
      );
      if (!location) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid location' });
      const next = [...storedLocations(track.externalRefs), location];
      return { locations: await saveLocations(ctx.session.user.id, track, next) };
    }),
  removeTrackLocation: protectedProcedure
    .input(z.object({ id: z.number().int(), locationId: z.string().min(1).max(128) }))
    .mutation(async ({ ctx, input }) => {
      if (input.locationId === 'primary' || input.locationId === 'preview')
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'The primary copy is removed with the track',
        });
      const track = await ownedTrack(ctx.session.user.id, input.id);
      const next = storedLocations(track.externalRefs).filter(
        (location) => location.id !== input.locationId,
      );
      return { locations: await saveLocations(ctx.session.user.id, track, next) };
    }),
  clientManifestDiff: protectedProcedure
    .input(
      z.object({
        previous: z.array(z.unknown()).max(20000),
        current: z.array(z.unknown()).max(20000),
      }),
    )
    .query(({ input }) =>
      diffClientManifest(normalizeManifest(input.previous), normalizeManifest(input.current)),
    ),
  chunkedUploadPlan: protectedProcedure
    .input(
      z.object({
        sizeBytes: z.number().int().positive().max(10_000_000_000_000),
        chunkBytes: z.number().int().positive().optional(),
        hash: z.string().max(256).optional(),
        existingHashes: z.array(z.string().max(256)).max(10000).optional(),
      }),
    )
    .query(({ input }) => planChunkedUpload(input)),
  chunkedUploadProgress: protectedProcedure
    .input(
      z.object({
        sizeBytes: z.number().int().positive().max(10_000_000_000_000),
        chunkBytes: z.number().int().positive().optional(),
        hash: z.string().max(256).optional(),
        existingHashes: z.array(z.string().max(256)).max(10000).optional(),
        ackedIndexes: z.array(z.number().int().min(0)).max(100000),
      }),
    )
    .query(({ input }) => uploadProgress(planChunkedUpload(input), input.ackedIndexes)),
  relayPlan: protectedProcedure
    .input(
      z.object({
        owner: z.object({
          deviceId: z.string().min(1).max(128),
          online: z.boolean(),
          lastSeenAtMs: z.number().int().min(0).nullable().optional(),
          consent: z.enum(['granted', 'denied', 'prompt']),
          consentGrantedAtMs: z.number().int().min(0).nullable().optional(),
          metered: z.boolean().optional(),
          batterySaver: z.boolean().optional(),
        }),
        requestingDeviceId: z.string().max(128),
        track: z.object({
          sizeBytes: z.number().int().positive().max(10_000_000_000_000),
          bitrateKbps: z.number().int().min(1).max(10000).nullable().optional(),
          durationSec: z.number().int().min(0).nullable().optional(),
        }),
        caps: z
          .object({
            maxConcurrentStreams: z.number().int().min(1).max(16).optional(),
            activeStreams: z.number().int().min(0).max(1000).optional(),
            maxBitrateKbps: z.number().int().min(32).max(10000).nullable().optional(),
            periodCapBytes: z.number().int().min(0).max(10_000_000_000_000).nullable().optional(),
            periodUsedBytes: z.number().int().min(0).max(10_000_000_000_000).optional(),
            sessionCapBytes: z.number().int().min(0).max(10_000_000_000_000).nullable().optional(),
          })
          .optional(),
      }),
    )
    .query(({ input }) => planRelayStream({ ...input, nowMs: Date.now() })),
  transientTranscodePlan: protectedProcedure
    .input(
      z.object({
        format: z.string().max(64).nullable().optional(),
        fileName: z.string().max(1024).optional(),
        codec: z.string().max(64).nullable().optional(),
        sizeBytes: z.number().int().positive().max(10_000_000_000_000),
        durationMs: z.number().int().min(0).nullable().optional(),
        bitrateKbps: z.number().int().min(1).max(10000).nullable().optional(),
        isSafari: z.boolean().optional(),
        serverReachable: z.boolean(),
        consent: z.enum(['granted', 'denied', 'prompt']),
        keepTranscode: z.enum(['offer', 'keep', 'discard']).optional(),
        hasServerCopy: z.boolean().optional(),
        hasOtherPlayableCopy: z.boolean().optional(),
        maxUploadBytes: z.number().int().positive().max(10_000_000_000_000).optional(),
        quotaHeadroomBytes: z.number().int().min(0).max(10_000_000_000_000).nullable().optional(),
        preferredProfileId: z.string().max(64).optional(),
        effectiveType: z.string().max(32).nullable().optional(),
        saveData: z.boolean().nullable().optional(),
        downlinkMbps: z.number().min(0).max(100000).nullable().optional(),
      }),
    )
    .query(({ input }) => planTransientTranscode(input)),
  tagWritebackPlan: protectedProcedure
    .input(
      z.object({
        current: z.record(
          z.string().max(64),
          z.union([z.string().max(10000), z.number(), z.null()]),
        ),
        desired: z.record(
          z.string().max(64),
          z.union([z.string().max(10000), z.number(), z.null()]),
        ),
        copies: z
          .array(
            z.object({
              id: z.string().min(1).max(128),
              kind: z.enum(['client', 'server', 'remote', 'relay', 'youtube']),
              fileName: z.string().max(1024).optional(),
              format: z.string().max(32).optional(),
              sizeBytes: z.number().int().min(0).max(10_000_000_000_000).optional(),
              hash: z.string().max(256).optional(),
              mtimeMs: z.number().int().min(0).optional(),
              expectedHash: z.string().max(256).optional(),
              expectedSizeBytes: z.number().int().min(0).max(10_000_000_000_000).optional(),
              expectedMtimeMs: z.number().int().min(0).optional(),
              deviceId: z.string().max(128).optional(),
              availability: z
                .enum(['available', 'offline', 'permission-needed', 'missing', 'unknown'])
                .optional(),
              handlePermission: z.enum(['granted', 'prompt', 'denied']).optional(),
            }),
          )
          .max(64),
        context: z
          .object({
            thisDeviceId: z.string().max(128).optional(),
            serverReachable: z.boolean().optional(),
          })
          .optional(),
      }),
    )
    .query(({ input }) => planTagWriteback(input)),
};
