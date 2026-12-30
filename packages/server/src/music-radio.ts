import { musicHistory, musicStations } from './db/schema';
import { dedupeRadioStations } from '@dockflow/client/lib/dedupe-radio-stations';
import { isHlsStream } from '@dockflow/client/lib/is-hls-stream';
import { isPlaylistUrl } from '@dockflow/client/lib/is-playlist-url';
import { normalizeRadioStation } from '@dockflow/client/lib/normalize-radio-station';
import { parseIcyStreamTitle } from '@dockflow/client/lib/parse-icy-stream-title';
import { parseRadioBrowserStation } from '@dockflow/client/lib/parse-radio-browser-station';
import { radioBrowserSearchParams } from '@dockflow/client/lib/radio-browser-search-params';
import { sortSavedStations } from '@dockflow/client/lib/sort-saved-stations';
import { splitIcyTitle } from '@dockflow/client/lib/split-icy-title';
import { streamUrlFromPlaylist } from '@dockflow/client/lib/stream-url-from-playlist';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { assertUpstreamUrlAllowed } from './assert-upstream-url-allowed';
import { fetchUpstream, fetchUpstreamStream } from './fetch-upstream';
import { getAuth } from './get-auth';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';
import { requireTupleCursor } from './require-keyset-cursor';
import { sortedKeysetPage } from './sorted-keyset-page';

/**
 * Music slice 8: internet radio (.agents/plans/music-app.md). Radio Browser
 * directory search/browse (name/country/genre/language), custom station
 * URLs (PLS/M3U playlists resolved server-side), favourites + recently
 * played, ICY now-playing metadata, and a same-origin stream proxy so
 * Icecast/Shoutcast streams without CORS still play through the WebAudio
 * EQ graph. Every procedure auto-projects as an MCP tool (ADR-0028).
 * All upstream fetches pass the shared SSRF guard.
 */

const RADIO_BROWSER_HOSTS = [
  'https://de1.api.radio-browser.info',
  'https://de2.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
];

const stationInput = z.object({
  name: z.string().min(1).max(200),
  streamUrl: z.string().min(4).max(2000),
  homepage: z.string().max(2000).default(''),
  favicon: z.string().max(2000).default(''),
  country: z.string().max(100).default(''),
  language: z.string().max(100).default(''),
  tags: z.string().max(500).default(''),
  codec: z.string().max(32).default(''),
  bitrate: z.number().int().min(0).max(2000).default(0),
  source: z.enum(['custom', 'radio-browser']).default('custom'),
  externalId: z.string().max(64).default(''),
});

async function searchRadioBrowser(filters: {
  name?: string | undefined;
  country?: string | undefined;
  tag?: string | undefined;
  language?: string | undefined;
  limit: number;
}) {
  const params = radioBrowserSearchParams(filters);
  let lastError = 'Radio Browser directory unavailable';
  for (const host of RADIO_BROWSER_HOSTS) {
    try {
      const result = await fetchUpstream(`${host}/json/stations/search?${params.toString()}`, {
        headers: [
          ['accept', 'application/json'],
          ['user-agent', 'Dockflow/0.1 (music radio)'],
        ],
        maxBytes: 4 * 1024 * 1024,
        timeoutMs: 15_000,
      });
      if (result.status < 200 || result.status >= 300) {
        lastError = `Radio Browser returned ${result.status}`;
        continue;
      }
      const parsed = JSON.parse(new TextDecoder().decode(result.body)) as unknown;
      if (!Array.isArray(parsed)) continue;
      const stations = parsed
        .map(parseRadioBrowserStation)
        .filter((station): station is NonNullable<typeof station> => Boolean(station));
      return dedupeRadioStations(stations);
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError;
    }
  }
  throw new TRPCError({ code: 'BAD_GATEWAY', message: lastError });
}

/** Resolve a PLS/M3U station URL to its first stream URL. */
async function resolvePlaylistUrl(streamUrl: string): Promise<string> {
  if (!isPlaylistUrl(streamUrl)) return streamUrl;
  const result = await fetchUpstream(streamUrl, {
    headers: [['user-agent', 'Dockflow/0.1 (music radio)']],
    maxBytes: 256 * 1024,
    timeoutMs: 15_000,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Playlist fetch returned ${result.status}`,
    });
  }
  const resolved = streamUrlFromPlaylist(new TextDecoder().decode(result.body));
  if (!resolved) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'No stream URL in that playlist' });
  }
  return resolved;
}

async function ownedStation(userId: string, id: number) {
  const db = requireDb();
  const [station] = await db
    .select()
    .from(musicStations)
    .where(and(eq(musicStations.id, id), eq(musicStations.userId, userId)))
    .limit(1);
  if (!station) throw new TRPCError({ code: 'NOT_FOUND', message: 'Station not found' });
  return station;
}

export const musicRadioProcedures = {
  radioStations: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicStations)
        .where(eq(musicStations.userId, ctx.session.user.id))
        .orderBy(desc(musicStations.createdAt), desc(musicStations.id));
      const stations = sortSavedStations([...rows].sort((a, b) => a.id - b.id)).map((station) => ({
        ...station,
        hls: isHlsStream(station.streamUrl),
      }));
      return sortedKeysetPage(stations, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'asc',
        // Composite of the saved-station sort: favourites first,
        // then most recently played, then name.
        keyOf: (station) => ({
          key: `${station.favourite ? '0' : '1'}:${String(
            9_999_999_999_999 - (station.lastPlayedAt?.getTime() ?? 0),
          ).padStart(13, '0')}:${station.name}`,
          id: String(station.id).padStart(20, '0'),
        }),
      });
    }),
  radioSearch: protectedProcedure
    .input(
      z.object({
        name: z.string().max(200).default(''),
        country: z.string().max(100).default(''),
        tag: z.string().max(100).default(''),
        language: z.string().max(100).default(''),
        limit: z.number().int().min(1).max(100).default(40),
      }),
    )
    .query(({ input }) =>
      searchRadioBrowser({
        name: input.name || undefined,
        country: input.country || undefined,
        tag: input.tag || undefined,
        language: input.language || undefined,
        limit: input.limit,
      }),
    ),
  radioAddStation: protectedProcedure.input(stationInput).mutation(async ({ ctx, input }) => {
    const normalized = normalizeRadioStation(input);
    if (!normalized) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Station needs a name and an http(s) stream URL without credentials',
      });
    }
    const streamUrl = await resolvePlaylistUrl(normalized.streamUrl);
    const db = requireDb();
    const [existing] = await db
      .select()
      .from(musicStations)
      .where(
        and(eq(musicStations.userId, ctx.session.user.id), eq(musicStations.streamUrl, streamUrl)),
      )
      .limit(1);
    if (existing) return { ...existing, hls: isHlsStream(existing.streamUrl), existed: true };
    // Natural key (user, source, external_id) is unique in the schema
    // (database.md §14): a directory station whose stream URL changed
    // resolves to the saved row instead of violating the constraint.
    if (normalized.externalId) {
      const [byExternalId] = await db
        .select()
        .from(musicStations)
        .where(
          and(
            eq(musicStations.userId, ctx.session.user.id),
            eq(musicStations.source, normalized.source ?? 'custom'),
            eq(musicStations.externalId, normalized.externalId),
          ),
        )
        .limit(1);
      if (byExternalId) {
        return { ...byExternalId, hls: isHlsStream(byExternalId.streamUrl), existed: true };
      }
    }
    const [row] = await db
      .insert(musicStations)
      .values({ ...normalized, streamUrl, userId: ctx.session.user.id })
      .returning();
    if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Insert failed' });
    return { ...row, hls: isHlsStream(row.streamUrl), existed: false };
  }),
  radioToggleFavourite: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const station = await ownedStation(ctx.session.user.id, input.id);
      const db = requireDb();
      const [row] = await db
        .update(musicStations)
        .set({ favourite: !station.favourite })
        .where(eq(musicStations.id, station.id))
        .returning();
      return row;
    }),
  radioRemoveStation: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const station = await ownedStation(ctx.session.user.id, input.id);
      const db = requireDb();
      await db.delete(musicStations).where(eq(musicStations.id, station.id));
      return { removed: station.id };
    }),
  radioRecordPlay: protectedProcedure
    .input(z.object({ id: z.number().int(), recordHistory: z.boolean().default(true) }))
    .mutation(async ({ ctx, input }) => {
      const station = await ownedStation(ctx.session.user.id, input.id);
      const db = requireDb();
      const [row] = await db
        .update(musicStations)
        .set({
          playCount: sql`${musicStations.playCount} + 1`,
          lastPlayedAt: new Date(),
        })
        .where(eq(musicStations.id, station.id))
        .returning();
      if (input.recordHistory) {
        await db.insert(musicHistory).values({
          userId: ctx.session.user.id,
          trackId: null,
          title: station.name,
          artist: 'Internet radio',
          album: station.tags,
          artworkUrl: station.favicon || null,
          contextLabel: 'radio',
        });
      }
      return row;
    }),
  /** ICY now-playing title for a saved station (null when the stream
   *  sends no metadata, e.g. HLS). */
  radioNowPlaying: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const station = await ownedStation(ctx.session.user.id, input.id);
      if (isHlsStream(station.streamUrl)) {
        return {
          station: station.name,
          title: null,
          artist: '',
          codec: station.codec,
          bitrate: station.bitrate,
        };
      }
      try {
        const result = await fetchUpstream(station.streamUrl, {
          headers: [
            ['user-agent', 'Dockflow/0.1 (music radio)'],
            ['icy-metadata', '1'],
          ],
          // One metadata interval is typically ≤ 64 KiB; cap well above it.
          maxBytes: 512 * 1024,
          timeoutMs: 10_000,
        });
        const headers = new Map(result.headers.map(([k, v]) => [k.toLowerCase(), v]));
        const metaint = Number(headers.get('icy-metaint'));
        const rawTitle = parseIcyStreamTitle(result.body, metaint);
        const split = rawTitle ? splitIcyTitle(rawTitle) : { artist: '', title: '' };
        return {
          station: headers.get('icy-name')?.trim() || station.name,
          title: split.title || null,
          artist: split.artist,
          codec: station.codec,
          bitrate: Number(headers.get('icy-br')) || station.bitrate,
        };
      } catch {
        return {
          station: station.name,
          title: null,
          artist: '',
          codec: station.codec,
          bitrate: station.bitrate,
        };
      }
    }),
};

/**
 * Same-origin radio stream proxy: GET /api/music/radio/:id
 * Session + ownership checked; every redirect hop passes the SSRF guard.
 * HLS stations play direct (manifest segment URLs are origin-relative);
 * Icecast/Shoutcast go through here so CORS never silences the EQ graph.
 */
export async function handleMusicRadioStream(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/music\/radio\/(\d+)$/);
  if (!match) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const db = requireDb();
  const [station] = await db
    .select()
    .from(musicStations)
    .where(and(eq(musicStations.id, Number(match[1])), eq(musicStations.userId, session.user.id)))
    .limit(1);
  if (!station) return Response.json({ error: 'station not found' }, { status: 404 });

  const response = await fetchUpstreamStream(station.streamUrl, {
    headers: [
      ['user-agent', 'Dockflow/0.1 (music radio)'],
      ['icy-metadata', '0'],
    ],
    maxRedirects: 5,
    signal: request.signal,
  }).catch((error: unknown) => {
    ignoreCaughtError(
      'handle music radio stream in music radio',
      error,
      'upstream unreachable; the 502 below is the outcome',
    );
    return null;
  });
  if (!response || response.status < 200 || response.status >= 300 || !response.body) {
    return Response.json(
      { error: response ? `upstream ${response.status}` : 'upstream unreachable' },
      { status: 502 },
    );
  }
  return new Response(response.body, {
    headers: {
      'content-type':
        response.headers.find(([name]) => name === 'content-type')?.[1] ?? 'audio/mpeg',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
