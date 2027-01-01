import { archiveSearchParams } from '@dockflow/client/lib/archive-search-params';
import { downloadEligibility } from '@dockflow/client/lib/download-eligibility';
import { jamendoSearchParams } from '@dockflow/client/lib/jamendo-search-params';
import {
  ARCHIVE_COLLECTIONS,
  REMOTE_SOURCES,
  type RemoteSourceId,
  type RemoteTrack,
} from '@dockflow/client/lib/music-remote-sources';
import { parseArchiveItem } from '@dockflow/client/lib/parse-archive-item';
import { parseArchiveSearch } from '@dockflow/client/lib/parse-archive-search';
import { parseAudiusTracks } from '@dockflow/client/lib/parse-audius-tracks';
import { parseJamendoTracks } from '@dockflow/client/lib/parse-jamendo-tracks';
import { remoteSource } from '@dockflow/client/lib/remote-source';
import { unifyRemoteResults } from '@dockflow/client/lib/unify-remote-results';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { fetchUpstream } from './fetch-upstream';
import { acquire } from './music/acquire';
import { hostProcedure, protectedProcedure } from './procedure';

/**
 * Music free & legal remote sources (slice 33, contract
 * .agents/requirements/music-remote-sources.md): Internet Archive + Audius
 * catalogue search/browse/stream with no key, Jamendo when
 * JAMENDO_CLIENT_ID is configured, Bandcamp/SoundCloud/Free Music
 * Archive as link-outs. Every procedure auto-projects as an MCP tool
 * (ADR-0028). All upstream fetches pass the shared SSRF guard;
 * downloads re-resolve server-side and verify licence eligibility
 * from the source's own metadata before the acquisition pipeline.
 */

const USER_AGENT = 'Dockflow/0.1 (music free sources)';

async function fetchJson(url: string): Promise<unknown> {
  const result = await fetchUpstream(url, {
    headers: [
      ['accept', 'application/json'],
      ['user-agent', USER_AGENT],
    ],
    maxBytes: 8 * 1024 * 1024,
    timeoutMs: 20_000,
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Upstream returned ${result.status}`);
  }
  const parsed = JSON.parse(new TextDecoder().decode(result.body)) as unknown;
  const upstreamError =
    parsed && typeof parsed === 'object' ? (parsed as { error?: unknown }).error : null;
  if (typeof upstreamError === 'string' && upstreamError) throw new Error(upstreamError);
  return parsed;
}

function jamendoClientId(): string {
  return process.env.JAMENDO_CLIENT_ID?.trim() ?? '';
}

export function remoteSourceStatus(): Array<{
  id: RemoteSourceId;
  name: string;
  kind: 'catalogue' | 'link-out';
  status: 'ready' | 'needs-key' | 'link-out';
  licenceModel: string;
  attribution: string;
  homepage: string;
  requiresEnv: string | null;
}> {
  return REMOTE_SOURCES.map((source) => ({
    id: source.id,
    name: source.name,
    kind: source.kind,
    status:
      source.kind === 'link-out'
        ? 'link-out'
        : source.requiresEnv && !process.env[source.requiresEnv]?.trim()
          ? 'needs-key'
          : 'ready',
    licenceModel: source.licenceModel,
    attribution: source.attribution,
    homepage: source.homepage,
    requiresEnv: source.requiresEnv,
  }));
}

async function searchArchive(query: string, limit: number, collection?: string, browse = false) {
  const params = archiveSearchParams({ query, collection, limit, browse });
  return parseArchiveSearch(
    await fetchJson(`https://archive.org/advancedsearch.php?${params.toString()}`),
  );
}

async function searchJamendo(query: string, limit: number, browse = false) {
  const clientId = jamendoClientId();
  if (!clientId) throw new Error('Jamendo needs JAMENDO_CLIENT_ID in .env');
  const params = jamendoSearchParams({ clientId, query, limit, browse });
  return parseJamendoTracks(
    await fetchJson(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`),
  );
}

async function searchAudius(query: string, limit: number, browse = false) {
  const url = browse
    ? `https://api.audius.co/v1/tracks/trending?app_name=Dockflow&limit=${limit}`
    : `https://api.audius.co/v1/tracks/search?app_name=Dockflow&query=${encodeURIComponent(query)}&limit=${limit}`;
  return parseAudiusTracks(await fetchJson(url));
}

const FETCHERS: Partial<
  Record<
    RemoteSourceId,
    (query: string, limit: number, collection?: string, browse?: boolean) => Promise<RemoteTrack[]>
  >
> = {
  'internet-archive': searchArchive,
  jamendo: (query, limit, _collection, browse) => searchJamendo(query, limit, browse),
  audius: (query, limit, _collection, browse) => searchAudius(query, limit, browse),
};

async function fanOut(
  query: string,
  sources: RemoteSourceId[],
  limit: number,
  collection?: string,
  browse = false,
) {
  const perSource = await Promise.all(
    sources.map(async (source) => {
      const fetcher = FETCHERS[source];
      if (!fetcher) return { source, tracks: [] as RemoteTrack[], error: 'Link-out source' };
      try {
        return { source, tracks: await fetcher(query, limit, collection, browse), error: '' };
      } catch (error) {
        return {
          source,
          tracks: [] as RemoteTrack[],
          error: error instanceof Error ? error.message : 'Source unavailable',
        };
      }
    }),
  );
  return {
    tracks: unifyRemoteResults(
      perSource.map((entry) => entry.tracks),
      query,
    ),
    sources: perSource.map(({ source, tracks, error }) => ({
      source,
      count: tracks.length,
      error,
    })),
  };
}

/** Re-resolve one track from its source so licence/download claims
 * come from the source, never from the client. */
async function resolveTrack(source: RemoteSourceId, externalId: string): Promise<RemoteTrack> {
  if (source === 'internet-archive') {
    const [identifier, ...rest] = externalId.split('/');
    if (!identifier) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Bad Archive id' });
    const files = parseArchiveItem(
      await fetchJson(`https://archive.org/metadata/${encodeURIComponent(identifier)}`),
      identifier,
    );
    const wanted = rest.join('/');
    const track = wanted ? files.find((file) => file.externalId === externalId) : files[0];
    if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'No playable file in item' });
    return track;
  }
  if (source === 'jamendo') {
    const clientId = jamendoClientId();
    if (!clientId)
      throw new TRPCError({
        code: 'PRECONDITION_FAILED',
        message: 'Jamendo needs JAMENDO_CLIENT_ID in .env',
      });
    const params = jamendoSearchParams({ clientId, query: '', limit: 1 });
    params.set('id', externalId);
    const [track] = parseJamendoTracks(
      await fetchJson(`https://api.jamendo.com/v3.0/tracks/?${params.toString()}`),
    );
    if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Jamendo track not found' });
    return track;
  }
  if (source === 'audius') {
    const [track] = parseAudiusTracks(
      await fetchJson(
        `https://api.audius.co/v1/tracks/${encodeURIComponent(externalId)}?app_name=Dockflow`,
      ).then((payload) => {
        const data = (payload as { data?: unknown }).data;
        return { data: Array.isArray(data) ? data : [data] };
      }),
    );
    if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Audius track not found' });
    return track;
  }
  throw new TRPCError({ code: 'BAD_REQUEST', message: 'Link-out sources cannot be resolved' });
}

const sourceId = z.enum([
  'internet-archive',
  'jamendo',
  'audius',
  'bandcamp',
  'soundcloud',
  'free-music-archive',
]);

export const musicRemoteSourceProcedures = {
  remoteSources: protectedProcedure.query(() => ({
    sources: remoteSourceStatus(),
    archiveCollections: ARCHIVE_COLLECTIONS,
  })),

  remoteSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().min(1).max(200),
        sources: z.array(sourceId).max(6).default(['internet-archive', 'jamendo', 'audius']),
        limit: z.number().int().min(1).max(50).default(20),
      }),
    )
    .query(({ input }) => fanOut(input.query, input.sources, input.limit)),

  remoteBrowse: protectedProcedure
    .input(
      z.object({
        source: sourceId.default('internet-archive'),
        collection: z.string().max(100).default('netlabels'),
        limit: z.number().int().min(1).max(50).default(24),
      }),
    )
    .query(({ input }) => {
      if (!remoteSource(input.source)?.capabilities.includes('browse')) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Source has no catalogue browse' });
      }
      return fanOut('', [input.source], input.limit, input.collection, true);
    }),

  remoteResolve: protectedProcedure
    .input(z.object({ source: sourceId, externalId: z.string().min(1).max(500) }))
    .query(async ({ input }) => {
      if (input.source === 'internet-archive' && !input.externalId.includes('/')) {
        const files = parseArchiveItem(
          await fetchJson(`https://archive.org/metadata/${encodeURIComponent(input.externalId)}`),
          input.externalId,
        );
        return { tracks: files };
      }
      return { tracks: [await resolveTrack(input.source, input.externalId)] };
    }),

  remoteDownload: hostProcedure
    .input(z.object({ source: sourceId, externalId: z.string().min(1).max(500) }))
    .mutation(async ({ ctx, input }) => {
      const track = await resolveTrack(input.source, input.externalId);
      const eligibility = downloadEligibility(track);
      if (!eligibility.allowed || !track.streamUrl) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: `Download not permitted: ${eligibility.reason}`,
        });
      }
      const result = await acquire(ctx.session.user.id, track.streamUrl);
      return { ...result, title: track.title, artist: track.artist, licence: track.licenceBadge };
    }),
};
