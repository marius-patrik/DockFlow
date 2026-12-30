import type { playlistStats } from '@/lib/playlist-stats';
/* biome-ignore-all format: declared wire-shape snapshot, one procedure per line */
/**
 * Typed music host contract (issue #319, row 52).
 *
 * The music panel/components live in this plugin package and must not import
 * the shell (`@/lib/trpc`, `@/lib/auth-client`, `@/lib/layout`,
 * `@/lib/context-bus`). Everything they need from the shell/server arrives
 * through this registry; the client registers the real implementation in
 * `packages/client/src/store/register-music-host.ts` before the panel (or
 * the sidebar/status surfaces) loads, and the defaults in
 * music-host-state keep the panel rendering signed-out/error states when
 * the plugin is absent or disabled, so the core boots without it.
 *
 * `MusicInputs`/`MusicOutputs` are the declared wire shapes of the server
 * `music` procedures the panel calls (snapshot at extraction; named types
 * are the plugin's own function types). The client glue asserts these
 * shapes against the real router input/output types, so server drift
 * breaks the client typecheck instead of silently desyncing the panel.
 * Adjust this snapshot when a procedure shape changes.
 */

import type { ScrobbleService } from '@dockflow/lib/service-keys/scrobble-service';
import type { ComponentType, ReactNode } from 'react';
import type { CaptionFormat } from '../../functions/music-accessibility';
import type { MusicAutomationEventType } from '../../functions/music-automation';
import type { KeyRelation } from '../../functions/music-automix';
import type { ClipKind } from '../../functions/music-creation';
import type { MusicDeviceCommandType, MusicDeviceKind } from '../../functions/music-devices';
import type { DynamicMixKind } from '../../functions/music-dynamic-mixes';
import type { ExplicitBadge, ReleaseVariantKind } from '../../functions/music-enrichment';
import type { PlaybackRoute } from '../../functions/music-formats';
import type { LibrarySourceKind } from '../../functions/music-library-sources';
import type { MetadataFieldMap } from '../../functions/music-metadata-depth';
import type { OfflineQuality, OfflineScopeKind } from '../../functions/music-offline';
import type {
  CollaboratorRole,
  PlaylistAccess,
  PlaylistDetails,
  PlaylistVisibility,
} from '../../functions/music-playlist-depth';
import type { PlaylistMatchMethod } from '../../functions/music-playlist-io';
import type { PlaylistSortField } from '../../functions/music-playlist-tools';
import type { ExplicitLabel } from '../../functions/music-privacy';
import type { RemoteSourceId } from '../../functions/music-remote-sources';
import type { LocationAvailability, LocationKind } from '../../functions/music-residency';
import type { ClientSourceMode, DevicePermission } from '../../functions/music-residency-depth';
import type { SmartField, SmartLimitBy, SmartOperator } from '../../functions/music-smart-playlist';
import type { ShareKind } from '../../functions/music-social';
import type { MusicStatsPeriod } from '../../functions/music-stats';

export interface MusicSession {
  data: { user: { id: string; email: string; name: string } } | null;
  isPending: boolean;
}

export interface MusicQueryOptions<Input, Output> {
  queryKey: readonly unknown[];
  queryFn?: (context: { signal?: AbortSignal }) => Promise<Output>;
  enabled?: boolean;
  staleTime?: number;
  gcTime?: number;
  refetchInterval?: number | false;
  retry?: boolean | number;
  input?: Input;
  onSuccess?: (data: Output) => void;
  onError?: (error: Error) => void;
  [key: string]: unknown;
}

export interface MusicMutationOptions<Input, Output> {
  mutationKey: readonly unknown[];
  mutationFn?: (input: Input) => Promise<Output>;
  onSuccess?: (data: Output, variables: Input) => void;
  onError?: (error: Error, variables: Input) => void;
  onMutate?: (variables: Input) => unknown;
  onSettled?: (data: Output | undefined, error: Error | null, variables: Input) => void;
  [key: string]: unknown;
}

export interface MusicQueryProcedure<Input, Output> {
  queryOptions: (
    input: Input,
    options?: Partial<MusicQueryOptions<Input, Output>>,
  ) => MusicQueryOptions<Input, Output>;
  queryKey: (input?: Input) => readonly unknown[];
}

export interface MusicMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: Partial<MusicMutationOptions<Input, Output>>,
  ) => MusicMutationOptions<Input, Output>;
  mutationKey: () => readonly unknown[];
}

/**
 * Playlist row as the panel reads it. The server `playlists` procedure
 * returns keyset pages whose item type is untyped (`any`) at the router
 * boundary; this is the declared row shape (playlist table row with
 * normalized details), so the panel stays typed.
 */
export interface MusicPlaylistRow {
  id: number;
  name: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
  kind: string;
  workspaceId: string;
  schemaVersion: number;
  uuidId: string | null;
  trackIds: number[];
  rules: unknown;
  details: PlaylistDetails;
}

/** Catalogue hit as the panel reads it (server CatalogueTrack shape). */
export interface MusicCatalogueTrack {
  title: string;
  artist: string;
  album: string;
  durationMs: number | null;
  isrc: string | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  providers: string[];
  explicitness: ExplicitLabel;
  externalRefs: { provider: string; id: string; url: string }[];
  score: number;
}

/** Recursive genre-tree node (server answer nests children untyped). */
export interface MusicGenreNode {
  path: string[];
  name: string;
  trackIds: number[];
  count: number;
  children: MusicGenreNode[];
}

/** Recursive folder-tree node (server answer nests children untyped). */
export interface MusicFolderNode {
  path: string;
  name: string;
  trackIds: number[];
  children: MusicFolderNode[];
  trackCount: number;
  totalDurationMs: number;
}

/** Lyrics answer as the panel reads it (server LyricsResult shape). */
export interface MusicLyrics {
  plain: string | null;
  synced: string | null;
  source: string;
  trackName: string;
  artistName: string;
}

export interface MusicInputs {
  acquireFromLink: { input: string; attested: true };
  activityFeed: void;
  addToLibrary: {
    title: string;
    artist?: string | undefined;
    album?: string | undefined;
    durationMs?: number | null | undefined;
    isrc?: string | null | undefined;
    artworkUrl?: string | null | undefined;
    previewUrl?: string | null | undefined;
    albumArtist?: string | undefined;
    composer?: string | undefined;
    genre?: string | undefined;
    year?: number | null | undefined;
    trackNo?: number | null | undefined;
    discNo?: number | null | undefined;
    rating?: number | undefined;
    bpm?: number | null | undefined;
    musicalKey?: string | undefined;
    externalRefs?: { provider: string; id: string; url: string }[] | undefined;
  };
  addToPlaylist: { id: number; trackIds: number[] };
  addToPlaylistSelection: {
    id: number;
    trackIds?: number[] | undefined;
    album?: string | undefined;
    artist?: string | undefined;
  };
  addTrackLocation: {
    id: number;
    location: {
      kind: string;
      uri: string;
      deviceId?: string | undefined;
      deviceName?: string | undefined;
      source?: string | undefined;
      format?: string | undefined;
      sizeBytes?: number | undefined;
      bitrateKbps?: number | undefined;
      availability?:
        | 'missing'
        | 'offline'
        | 'unknown'
        | 'available'
        | 'permission-needed'
        | undefined;
      hash?: string | undefined;
    };
  };
  albumCredits: { artist: string; album: string };
  albumPage: { album: string; artist?: string | undefined };
  analysisOverview: void;
  analysisQueue: void;
  analysisQueueControl: { action: 'cancel' | 'pause' | 'resume' };
  analyzeLibrary: { onlyMissing?: boolean | undefined; limit?: number | undefined };
  applyAutoTag: {
    id: number;
    recordingId: string;
    fields: (
      | 'title'
      | 'artist'
      | 'album'
      | 'isrc'
      | 'year'
      | 'label'
      | 'barcode'
      | 'catalogueNumber'
      | 'musicBrainzIds'
    )[];
  };
  artistPage: { name: string };
  artworkCacheStats: void;
  autoTagCandidates: { id: number };
  automationEvents: void;
  automationHooks: void;
  automixPlan: {
    seedTrackId?: number | null | undefined;
    length?: number | undefined;
    arc?: 'flat' | 'build' | 'peak' | 'cooldown' | undefined;
    artistSpacing?: number | undefined;
    analysedOnly?: boolean | undefined;
  };
  automixSavePlaylist: { name: string; trackIds: number[] };
  autoplaySimilar: {
    seedTrackIds?: number[] | undefined;
    excludeTrackIds?: number[] | undefined;
    limit?: number | undefined;
    hideExplicit?: boolean | undefined;
  };
  backupLibrary: void;
  blockAccount: { userId: string; block: boolean };
  browsingArtists: { mode?: 'album' | 'track' | undefined };
  catalogueAlbum: {
    releaseId?: string | undefined;
    artist?: string | undefined;
    album?: string | undefined;
  };
  catalogueArtist: { name: string };
  catalogueProviders: void;
  catalogueSearch: {
    query: string;
    limit?: number | undefined;
    sourcePriority?: ('musicbrainz' | 'deezer' | 'itunes' | 'discogs')[] | undefined;
  };
  clearArtworkCache: void;
  clearTranscodeCache: void;
  clientSourceSync: {
    deviceId: string;
    sourceName: string;
    previous: unknown[];
    current: unknown[];
    deviceName?: string | undefined;
    markMissing?: boolean | undefined;
  };
  clipExport: {
    trackId: number;
    kind?: 'clip' | 'sample' | 'ringtone' | undefined;
    startSec?: number | undefined;
    endSec?: number | null | undefined;
    fadeInSec?: number | undefined;
    fadeOutSec?: number | undefined;
    normalise?: boolean | undefined;
    format?: 'mp3' | 'wav' | 'm4a' | 'ogg' | 'flac' | 'opus' | undefined;
    bitrateKbps?: number | null | undefined;
    saveToLibrary?: boolean | undefined;
  };
  collaborativePlaylists: void;
  commentShare: { token: string; body: string };
  composerPage: { name: string };
  convertTrack: {
    trackId: number;
    format?: 'mp3' | 'wav' | 'm4a' | 'ogg' | 'flac' | 'opus' | undefined;
    bitrateKbps?: number | null | undefined;
    fadeInSec?: number | undefined;
    fadeOutSec?: number | undefined;
    normalise?: boolean | undefined;
    saveToLibrary?: boolean | undefined;
  };
  copyMovePlan: {
    fromKind: 'remote' | 'youtube' | 'server' | 'client' | 'relay';
    toKind: 'remote' | 'youtube' | 'server' | 'client' | 'relay';
    sizeBytes?: number | null | undefined;
    serverBytes?: number | null | undefined;
    quotaBytes?: number | null | undefined;
    deviceOnline?: boolean | undefined;
  };
  createAutomationHook: {
    name: string;
    url: string;
    events: (
      | 'track.change'
      | 'playlist.created'
      | 'playlist.updated'
      | 'playlist.deleted'
      | 'queue.changed'
      | 'automation.test'
    )[];
    secret?: string | undefined;
  };
  createPlaylist: { name: string; trackIds?: number[] | undefined };
  createShare: {
    kind: 'album' | 'track' | 'playlist';
    trackId?: number | undefined;
    playlistId?: number | undefined;
    albumArtist?: string | undefined;
    album?: string | undefined;
    startSec?: number | undefined;
    visibility?: 'link' | 'public' | undefined;
    expiresInDays?: number | null | undefined;
  };
  createSmartPlaylist: {
    name: string;
    rules?:
      | {
          rules: {
            field:
              | 'title'
              | 'source'
              | 'favourite'
              | 'format'
              | 'artist'
              | 'album'
              | 'residency'
              | 'albumArtist'
              | 'composer'
              | 'genre'
              | 'year'
              | 'rating'
              | 'bpm'
              | 'musicalKey'
              | 'loudnessLufs'
              | 'energy'
              | 'danceability'
              | 'valence'
              | 'lossless'
              | 'plays'
              | 'durationMinutes'
              | 'dateAddedDays'
              | 'lastPlayedDays';
            operator:
              | 'startsWith'
              | 'never'
              | 'contains'
              | 'atLeast'
              | 'greaterThan'
              | 'lessThan'
              | 'is'
              | 'isNot'
              | 'atMost'
              | 'withinDays'
              | 'notWithinDays';
            value: string | number | boolean;
          }[];
          match?: 'all' | 'any' | undefined;
          limit?: number | null | undefined;
          limitBy?: 'random' | 'mostRecent' | 'leastRecent' | 'mostPlayed' | undefined;
        }
      | undefined;
    templateId?: string | undefined;
  };
  dedupePlaylist: { id: number };
  deleteAutomationHook: { id: string };
  deleteHistory: {
    scope: 'all' | 'range' | 'before';
    before?: string | undefined;
    from?: string | undefined;
    to?: string | undefined;
  };
  deleteMyMusicData: { confirm: 'DELETE' };
  deletePlaylist: { id: number };
  deleteShareComment: { commentId: number };
  deviceCommand: { fromDeviceId: string; targetDeviceId: string; command: Record<string, unknown> };
  deviceForget: { deviceId: string };
  deviceHeartbeat: {
    deviceId: string;
    name: string;
    kind: 'unknown' | 'phone' | 'browser' | 'tablet' | 'desktop' | 'tv';
    state: Record<string, unknown>;
  };
  deviceSources: void;
  devices: void;
  duplicatePlaylist: { id: number };
  dynamicMixes:
    | void
    | {
        limit?: number | undefined;
        seed?: string | undefined;
        followedArtists?: string[] | undefined;
        blendArtists?: (string | { artist: string; weight: number })[] | undefined;
        mood?: 'focus' | 'workout' | 'chill' | undefined;
        decade?: number | undefined;
        seedTrackId?: number | undefined;
        externalCandidates?:
          | {
              title: string;
              artist: string;
              source: string;
              ref: string;
              album?: string | undefined;
              year?: number | null | undefined;
            }[]
          | undefined;
      }
    | undefined;
  enhancePlaylist: { id: number; limit?: number | undefined };
  enrichmentArtistPage: { artist: string; mbid?: string | null | undefined };
  enrichmentOverview: { popularityLimit?: number | undefined };
  episodeCaptions: { episodeId: number };
  exportHistory: {
    format?: 'json' | 'csv' | undefined;
    query?: string | undefined;
    period?: 'all' | '7d' | '30d' | '90d' | '365d' | undefined;
  };
  exportLibrary: { format?: 'json' | 'csv' | 'm3u8' | undefined };
  exportMyData: void;
  exportPlaylist: { id: number; format?: 'json' | 'csv' | 'm3u8' | undefined };
  exportPlaylistFile: { id: number; format?: 'json' | 'csv' | 'xspf' | 'pls' | 'm3u8' | undefined };
  filenamePattern: { pattern: string; filename?: string | undefined; id?: number | undefined };
  folderTree: void;
  followAccount: { userId: string; follow: boolean };
  followedNewReleases: {
    followed?: { name: string; since: string; mbid?: string | null | undefined }[] | undefined;
  };
  formatCatalogue: void;
  genrePage: { name: string };
  genreTree: void;
  globalSearch: {
    query?: string | undefined;
    types?: ('artist' | 'album' | 'track' | 'playlist')[] | undefined;
    genre?: string | undefined;
    yearFrom?: number | null | undefined;
    yearTo?: number | null | undefined;
    losslessOnly?: boolean | undefined;
    source?: string | undefined;
    limit?: number | undefined;
  };
  history:
    | void
    | {
        limit?: number | undefined;
        query?: string | undefined;
        period?: 'all' | '7d' | '30d' | '90d' | '365d' | undefined;
      }
    | undefined;
  home: { sectionSize?: number | undefined };
  identifyTrack: { id: number };
  importPlaylistFile: {
    content: string;
    filename?: string | null | undefined;
    basePath?: string | null | undefined;
    name?: string | null | undefined;
    skipDuplicates?: boolean | undefined;
  };
  library: void;
  libraryHealth:
    | void
    | { quotaBytes?: number | undefined; deepProbe?: boolean | undefined }
    | undefined;
  libraryPage: {
    query?: string | undefined;
    cursor?: string | undefined;
    limit?: number | undefined;
    sort?: 'title' | 'artist' | 'album' | 'dateAdded' | undefined;
    favouritesOnly?: boolean | undefined;
  };
  libraryRootStatus: { path: string };
  librarySourceCatalogue: void;
  likeShare: { token: string; like: boolean };
  lyrics: { artist: string; title: string };
  mergePlaylists: { ids: number[]; name: string; skipDuplicates?: boolean | undefined };
  mixtapeExport: {
    playlistId?: number | null | undefined;
    trackIds?: number[] | undefined;
    title?: string | undefined;
    format?: 'mp3' | 'm4a' | 'ogg' | 'flac' | 'opus' | undefined;
    bitrateKbps?: number | null | undefined;
    crossfadeSec?: number | undefined;
    normalise?: boolean | undefined;
  };
  movePlaylistPositions: { id: number; positions: number[]; targetIndex: number };
  myShares: void;
  nowPlaying: void;
  offlineCollections: void;
  offlinePlan: {
    kind: 'artist' | 'album' | 'smart' | 'favourites' | 'playlist';
    key?: string | undefined;
    quality?: 'normal' | 'low' | 'high' | 'original' | undefined;
  };
  offlineStorage: void;
  performanceCatalogue: void;
  playbackControl: {
    action: 'next' | 'toggle' | 'previous' | 'volume' | 'play' | 'pause' | 'seek';
    deviceId?: string | undefined;
    positionSec?: number | undefined;
    volume?: number | undefined;
  };
  playlistFolders: void;
  playlistHistory: { id: number };
  playlistPage: { id: number };
  playlistRadio: { id: number; limit?: number | undefined };
  playlistStats: { id: number };
  playlists: void | { limit?: number | undefined; cursor?: string | undefined } | undefined;
  podcastAddBookmark: { episodeId: number; positionSec: number; note?: string | undefined };
  podcastBookmarks: void | { episodeId?: number | undefined } | undefined;
  podcastDeleteBookmark: { id: number };
  podcastEpisodes: {
    podcastId: number;
    filter?: 'all' | 'in-progress' | 'unplayed' | undefined;
    limit?: number | undefined;
  };
  podcastExportOpml: void;
  podcastImportOpml: { content: string };
  podcastMarkPlayed: { episodeId: number; played: boolean };
  podcastRefresh: { id: number };
  podcastRefreshAll: void;
  podcastSearch: { query: string; limit?: number | undefined };
  podcastSubscribe: { feedUrl: string };
  podcastSubscriptions: void;
  podcastUnsubscribe: { id: number };
  podcastUpdateProgress: {
    episodeId: number;
    positionSec: number;
    durationSec?: number | undefined;
    recordHistory?: boolean | undefined;
  };
  portableExport: {
    kind: 'artist' | 'album' | 'smart' | 'favourites' | 'playlist';
    key?: string | undefined;
    quality?: 'normal' | 'low' | 'high' | 'original' | undefined;
  };
  previewPlaylistImport: {
    content: string;
    filename?: string | null | undefined;
    basePath?: string | null | undefined;
  };
  previewSmartPlaylist: {
    rules: {
      rules: {
        field:
          | 'title'
          | 'source'
          | 'favourite'
          | 'format'
          | 'artist'
          | 'album'
          | 'residency'
          | 'albumArtist'
          | 'composer'
          | 'genre'
          | 'year'
          | 'rating'
          | 'bpm'
          | 'musicalKey'
          | 'loudnessLufs'
          | 'energy'
          | 'danceability'
          | 'valence'
          | 'lossless'
          | 'plays'
          | 'durationMinutes'
          | 'dateAddedDays'
          | 'lastPlayedDays';
        operator:
          | 'startsWith'
          | 'never'
          | 'contains'
          | 'atLeast'
          | 'greaterThan'
          | 'lessThan'
          | 'is'
          | 'isNot'
          | 'atMost'
          | 'withinDays'
          | 'notWithinDays';
        value: string | number | boolean;
      }[];
      match?: 'all' | 'any' | undefined;
      limit?: number | null | undefined;
      limitBy?: 'random' | 'mostRecent' | 'leastRecent' | 'mostPlayed' | undefined;
    };
  };
  privacyCatalogue: void;
  purgePlaylist: { id: number };
  queue: void;
  radioAddStation: {
    name: string;
    streamUrl: string;
    homepage?: string | undefined;
    favicon?: string | undefined;
    country?: string | undefined;
    language?: string | undefined;
    tags?: string | undefined;
    codec?: string | undefined;
    bitrate?: number | undefined;
    source?: 'custom' | 'radio-browser' | undefined;
    externalId?: string | undefined;
  };
  radioNowPlaying: { id: number };
  radioRecordPlay: { id: number; recordHistory?: boolean | undefined };
  radioRemoveStation: { id: number };
  radioSearch: {
    name?: string | undefined;
    country?: string | undefined;
    tag?: string | undefined;
    language?: string | undefined;
    limit?: number | undefined;
  };
  radioSeeded: {
    kind: 'artist' | 'genre' | 'song' | 'mood';
    seed: string;
    seedTrackId?: number | undefined;
    limit?: number | undefined;
    excludeIds?: number[] | undefined;
  };
  radioStations: void;
  radioToggleFavourite: { id: number };
  recordPlay: {
    title: string;
    trackId?: number | null | undefined;
    artist?: string | undefined;
    album?: string | undefined;
    artworkUrl?: string | null | undefined;
    contextLabel?: string | undefined;
  };
  refreshTrackFileMetadata: {
    id: number;
    apply?: 'none' | 'fill-missing' | 'file-wins' | undefined;
  };
  registerClientTrack: {
    title: string;
    relPath: string;
    artist?: string | undefined;
    album?: string | undefined;
    durationMs?: number | null | undefined;
    isrc?: string | null | undefined;
    artworkUrl?: string | null | undefined;
    previewUrl?: string | null | undefined;
    albumArtist?: string | undefined;
    composer?: string | undefined;
    genre?: string | undefined;
    year?: number | null | undefined;
    trackNo?: number | null | undefined;
    discNo?: number | null | undefined;
    rating?: number | undefined;
    bpm?: number | null | undefined;
    musicalKey?: string | undefined;
    externalRefs?: { provider: string; id: string; url: string }[] | undefined;
    sizeBytes?: number | undefined;
  };
  relinkTrack: { trackId: number; objectName: string };
  remoteBrowse: {
    source?:
      | 'internet-archive'
      | 'jamendo'
      | 'audius'
      | 'bandcamp'
      | 'soundcloud'
      | 'free-music-archive'
      | undefined;
    collection?: string | undefined;
    limit?: number | undefined;
  };
  remoteDownload: {
    source:
      | 'internet-archive'
      | 'jamendo'
      | 'audius'
      | 'bandcamp'
      | 'soundcloud'
      | 'free-music-archive';
    externalId: string;
  };
  remoteResolve: {
    source:
      | 'internet-archive'
      | 'jamendo'
      | 'audius'
      | 'bandcamp'
      | 'soundcloud'
      | 'free-music-archive';
    externalId: string;
  };
  remoteSearch: {
    query: string;
    sources?:
      | (
          | 'internet-archive'
          | 'jamendo'
          | 'audius'
          | 'bandcamp'
          | 'soundcloud'
          | 'free-music-archive'
        )[]
      | undefined;
    limit?: number | undefined;
  };
  remoteSources: void;
  removeFromLibrary: { id: number };
  removePlaylistPositions: { id: number; positions: number[] };
  removeQuarantined: { trackIds: number[] };
  removeTrackLocation: { id: number; locationId: string };
  renameGenre: { from: string; to: string };
  renamePlaylist: { id: number; name: string };
  reportShare: {
    token: string;
    commentId?: number | null | undefined;
    reason?: string | undefined;
  };
  residencySummary:
    | void
    | {
        quotaBytes?: number | null | undefined;
        filter?: string | undefined;
        context?:
          | {
              deviceId?: string | undefined;
              serverReachable?: boolean | undefined;
              preferLossless?: boolean | undefined;
              maxBitrateKbps?: number | null | undefined;
            }
          | undefined;
      }
    | undefined;
  resolveDuplicates: { keepTrackId: number; removeTrackIds: number[] };
  resolveShare: { token: string };
  restoreLibrary: { backup: unknown };
  restorePlaylist: { id: number };
  restorePlaylistVersion: { id: number; index: number };
  revokeShare: { token: string };
  saveDynamicMix: {
    kind:
      | 'blend'
      | 'daily'
      | 'weekly'
      | 'mood'
      | 'onRepeat'
      | 'repeatRewind'
      | 'discover'
      | 'releaseRadar'
      | 'timeCapsule'
      | 'smartShuffle';
    limit?: number | undefined;
    seed?: string | undefined;
    followedArtists?: string[] | undefined;
    blendArtists?: (string | { artist: string; weight: number })[] | undefined;
    mood?: 'focus' | 'workout' | 'chill' | undefined;
    decade?: number | undefined;
    seedTrackId?: number | undefined;
    externalCandidates?:
      | {
          title: string;
          artist: string;
          source: string;
          ref: string;
          album?: string | undefined;
          year?: number | null | undefined;
        }[]
      | undefined;
    name?: string | undefined;
  };
  saveSharedToLibrary: { token: string };
  scanHostFolder: { path: string; offset?: number | undefined; limit?: number | undefined };
  setPlaylistCollaborators: {
    id: number;
    collaborators: {
      userId: string;
      name?: string | undefined;
      role?: 'viewer' | 'editor' | undefined;
    }[];
  };
  setPlaylistTracks: { id: number; trackIds: number[] };
  setPreferredLocation: { id: number; locationId: string };
  setQueue: {
    items: {
      trackId: number | null;
      title: string;
      artist: string;
      artworkUrl: string | null;
      url: string | null;
      durationMs: number | null;
      origin?: 'queued' | 'context' | 'autoplay' | undefined;
    }[];
    currentIndex: number;
    contextLabel?: string | undefined;
    shuffle?: boolean | undefined;
    repeat?: 'all' | 'off' | 'one' | undefined;
  };
  setTrackArtwork: {
    ids: number[];
    source:
      | { kind: 'url'; url: string }
      | { kind: 'upload'; base64: string }
      | { kind: 'coverArtArchive' }
      | { kind: 'remove' };
    embed?: boolean | undefined;
  };
  shareCard: { token: string };
  smartPlaylistFromText: { text: string; name?: string | undefined; create?: boolean | undefined };
  snapshotSmartPlaylist: { id: number };
  socialDirectory: void;
  socialProfile: void;
  socialProfilePage: { userId: string };
  sortPlaylist: {
    id: number;
    field: 'duration' | 'title' | 'artist' | 'album' | 'genre' | 'year' | 'rating' | 'bpm';
    direction?: 'asc' | 'desc' | undefined;
  };
  statistics: void | { period?: 'all' | '7d' | '30d' | '90d' | '365d' | undefined } | undefined;
  syncManifest: { quality?: 'normal' | 'low' | 'high' | 'original' | undefined };
  testAutomationHook: { id: string };
  toggleFavourite: { id: number; favourite: boolean };
  trackFormatInfo: { trackId: number };
  trackMetadataDetail: { id: number };
  transferPlayback: {
    fromDeviceId: string;
    sourceDeviceId: string;
    targetDeviceId: string;
    queue: {
      items: {
        trackId: number | null;
        title: string;
        artist: string;
        artworkUrl: string | null;
        url: string | null;
        durationMs: number | null;
      }[];
      currentIndex: number;
      contextLabel: string;
      shuffle: boolean;
      repeat: 'all' | 'off' | 'one';
    };
  };
  trashPlaylist: { id: number };
  trashedPlaylists: void;
  undoMetadataEdit: {
    entries: {
      id: number;
      core: {
        title: string;
        artist: string;
        album: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        isrc: string | null;
      };
      extendedMetadata: Record<string, unknown>;
      artworkUrl: string | null;
      location: string | null;
      sizeBytes: number | null;
      format: string | null;
      fileMetadata: Record<string, unknown> | null;
    }[];
  };
  undoPlaylistSort: { id: number; trackIds: number[] };
  updatePlaylistDetails: {
    id: number;
    description?: string | undefined;
    coverUrl?: string | null | undefined;
    folder?: string | undefined;
    pinned?: boolean | undefined;
    visibility?: 'public' | 'private' | undefined;
  };
  updateSmartPlaylistRules: {
    id: number;
    rules: {
      rules: {
        field:
          | 'title'
          | 'source'
          | 'favourite'
          | 'format'
          | 'artist'
          | 'album'
          | 'residency'
          | 'albumArtist'
          | 'composer'
          | 'genre'
          | 'year'
          | 'rating'
          | 'bpm'
          | 'musicalKey'
          | 'loudnessLufs'
          | 'energy'
          | 'danceability'
          | 'valence'
          | 'lossless'
          | 'plays'
          | 'durationMinutes'
          | 'dateAddedDays'
          | 'lastPlayedDays';
        operator:
          | 'startsWith'
          | 'never'
          | 'contains'
          | 'atLeast'
          | 'greaterThan'
          | 'lessThan'
          | 'is'
          | 'isNot'
          | 'atMost'
          | 'withinDays'
          | 'notWithinDays';
        value: string | number | boolean;
      }[];
      match?: 'all' | 'any' | undefined;
      limit?: number | null | undefined;
      limitBy?: 'random' | 'mostRecent' | 'leastRecent' | 'mostPlayed' | undefined;
    };
  };
  updateSocialProfile: {
    profilePublic: boolean;
    showTopArtists: boolean;
    showRecentPlays: boolean;
    showPublicPlaylists: boolean;
    bio: string;
  };
  updateTrackMetadata: {
    ids: number[];
    patch: Partial<
      Record<
        | 'title'
        | 'artist'
        | 'album'
        | 'artworkUrl'
        | 'isrc'
        | 'albumArtist'
        | 'composer'
        | 'genre'
        | 'year'
        | 'trackNo'
        | 'discNo'
        | 'rating'
        | 'bpm'
        | 'musicalKey'
        | 'label'
        | 'barcode'
        | 'copyright'
        | 'artists'
        | 'replayGainTrackGainDb'
        | 'replayGainTrackPeak'
        | 'replayGainAlbumGainDb'
        | 'replayGainAlbumPeak'
        | 'catalogueNumber'
        | 'compilation'
        | 'work'
        | 'movement'
        | 'conductor'
        | 'orchestra'
        | 'soloist'
        | 'artistSort'
        | 'albumSort'
        | 'titleSort'
        | 'musicBrainzRecordingId'
        | 'musicBrainzReleaseId'
        | 'musicBrainzArtistId'
        | 'embeddedLyrics'
        | 'tagPlayCount',
        string | number | boolean | null
      >
    >;
  };
  uploadToLibrary: { filename: string; base64: string };
  validateRemoteSource: {
    kind:
      | 'upload'
      | 'files'
      | 'webdav'
      | 'local-folder'
      | 'subsonic'
      | 'jellyfin'
      | 's3'
      | 'smb-nfs'
      | 'explorer'
      | 'browser-downloads';
    url?: string | undefined;
    username?: string | undefined;
    password?: string | undefined;
    bucket?: string | undefined;
    region?: string | undefined;
    prefix?: string | undefined;
    path?: string | undefined;
  };
  waveform: { trackId: number; buckets?: number | undefined };
  wishlistCheck: {
    entries: {
      title: string;
      artist?: string | undefined;
      album?: string | undefined;
      isrc?: string | null | undefined;
      providers?: string[] | undefined;
      externalRefs?: { provider: string; id: string; url: string }[] | undefined;
      addedAt?: number | undefined;
      note?: string | undefined;
    }[];
  };
  writeTrackTags: { ids: number[] };
  youtubeMatch: { artist: string; title: string };
}

export interface MusicOutputs {
  acquireFromLink: { jobId: number; trackIds: number[] };
  activityFeed: {
    entries: {
      userId: string;
      kind: 'share' | 'play';
      title: string;
      artist: string;
      token: string | null;
      atMs: number;
      userName: string;
      shareKind: ShareKind | null;
    }[];
    followingCount: number;
  };
  addToLibrary: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string;
    schemaVersion: number;
    sizeBytes: number | null;
    blobSha: string | null;
    uuidId: string | null;
    title: string;
    source: string;
    favourite: boolean;
    format: string | null;
    artist: string;
    album: string;
    artworkUrl: string | null;
    durationMs: number | null;
    isrc: string | null;
    previewUrl: string | null;
    residency: string;
    location: string | null;
    albumArtist: string;
    composer: string;
    genre: string;
    year: number | null;
    trackNo: number | null;
    discNo: number | null;
    rating: number;
    bpm: number | null;
    musicalKey: string;
    loudnessLufs: number | null;
    truePeakDb: number | null;
    energy: number | null;
    danceability: number | null;
    valence: number | null;
    analyzedAt: string | null;
    externalRefs?: unknown;
    extendedMetadata?: unknown;
    fileMetadata?: unknown;
    analysis?: unknown;
  };
  addToPlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds?: unknown;
    rules?: unknown;
    details?: unknown;
  };
  addToPlaylistSelection: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    added: number;
    trackIds?: unknown;
    rules?: unknown;
  };
  addTrackLocation: {
    locations: {
      id: string;
      primary: boolean;
      kind: LocationKind;
      hash: string;
      sizeBytes: number | null;
      source: string;
      format: string | null;
      uri: string;
      lossless: boolean;
      bitrateKbps: number | null;
      deviceId: string;
      deviceName: string;
      availability: LocationAvailability;
      preferred: boolean;
      lastSeenAt: string | null;
    }[];
  };
  albumCredits: {
    source: string | null;
    images: {
      id: string;
      types: string[];
      comment: string;
      imageUrl: string;
      thumbnailUrl: string;
      isBooklet: boolean;
    }[];
    credits: {
      date: string;
      status: string;
      title: string;
      country: string;
      labels: { name: string; catalogNumber: string }[];
      barcode: string;
      mbid: string;
      trackCount: number;
      artistCredit: string;
      asin: string;
      packaging: string;
    } | null;
  };
  albumPage: {
    artist: string;
    album: string;
    artworkUrl: string | null;
    credits: {
      composers: string[];
      genres: string[];
      years: number[];
      formats: string[];
      labels: string[];
      catalogueNumbers: string[];
    };
    trackCount: number;
    discs: {
      discNo: number;
      tracks: {
        id: number;
        createdAt: string;
        sizeBytes: number | null;
        title: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        residency: string;
        location?: string | null;
        albumArtist?: string;
        composer?: string;
        genre?: string;
        year?: number | null;
        trackNo?: number | null;
        discNo?: number | null;
        rating?: number;
        bpm?: number | null;
        musicalKey?: string;
        extendedMetadata?: unknown;
        loudnessLufs?: number | null;
        energy?: number | null;
        danceability?: number | null;
        valence?: number | null;
        playCount?: number;
        bitrateKbps?: number | null;
        downloaded?: boolean;
        explicit?: boolean;
      }[];
    }[];
    totalDurationMs: number;
    moreByArtist: Array<{ album: string; artist: string; trackCount: number; year: number | null }>;
  } | null;
  analysisOverview: {
    totalTracks: number;
    serverTracks: number;
    analysedTracks: number;
    averageBpm: number | null;
    averageLoudnessLufs: number | null;
    averageEnergy: number | null;
    averageDanceability: number | null;
    averageValence: number | null;
    camelot: { code: string; count: number }[];
    mostEnergetic: {
      id: number;
      title: string;
      artist: string;
      bpm: number | null;
      musicalKey: string;
      camelot: string | null;
      loudnessLufs: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
    }[];
    loudest: {
      id: number;
      title: string;
      artist: string;
      bpm: number | null;
      musicalKey: string;
      camelot: string | null;
      loudnessLufs: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
    }[];
    quietest: {
      id: number;
      title: string;
      artist: string;
      bpm: number | null;
      musicalKey: string;
      camelot: string | null;
      loudnessLufs: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
    }[];
  };
  analysisQueue: {
    state: 'running' | 'paused' | 'cancelled' | 'finished';
    errors: string[];
    total: number;
    done: number;
    skipped: number;
    failed: number;
    startedAt: string;
    finishedAt: string | null;
    currentTitle: string | null;
  } | null;
  analysisQueueControl: {
    state: 'running' | 'paused' | 'cancelled' | 'finished';
    errors: string[];
    total: number;
    done: number;
    skipped: number;
    failed: number;
    startedAt: string;
    finishedAt: string | null;
    currentTitle: string | null;
  } | null;
  analyzeLibrary: {
    state: 'running' | 'paused' | 'cancelled' | 'finished';
    errors: string[];
    total: number;
    done: number;
    skipped: number;
    failed: number;
    startedAt: string;
    finishedAt: string | null;
    currentTitle: string | null;
  };
  applyAutoTag: {
    undo: {
      id: number;
      sizeBytes: number | null;
      format: string | null;
      artworkUrl: string | null;
      location: string | null;
      extendedMetadata: Record<string, unknown>;
      fileMetadata: Record<string, unknown> | null;
      core: {
        title: string;
        artist: string;
        album: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        isrc: string | null;
      };
    }[];
    track: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      schemaVersion: number;
      sizeBytes: number | null;
      blobSha: string | null;
      uuidId: string | null;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      residency: string;
      location: string | null;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      truePeakDb: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      analyzedAt: string | null;
      externalRefs?: unknown;
      extendedMetadata?: unknown;
      fileMetadata?: unknown;
      analysis?: unknown;
    };
    candidate: {
      title: string;
      artist: string;
      album: string;
      year: number | null;
      label: string;
      barcode: string;
      score: number;
      releaseId: string;
      catalogueNumber: string;
      recordingId: string;
      artistId: string;
      isrcs: string[];
      coverArtUrl: string | null;
    };
  };
  artistPage: {
    artist: string;
    topTracks: {
      id: number;
      createdAt: string;
      sizeBytes: number | null;
      title: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      residency: string;
      location?: string | null;
      albumArtist?: string;
      composer?: string;
      genre?: string;
      year?: number | null;
      trackNo?: number | null;
      discNo?: number | null;
      rating?: number;
      bpm?: number | null;
      musicalKey?: string;
      extendedMetadata?: unknown;
      loudnessLufs?: number | null;
      energy?: number | null;
      danceability?: number | null;
      valence?: number | null;
      playCount?: number;
      bitrateKbps?: number | null;
      downloaded?: boolean;
      explicit?: boolean;
    }[];
    trackCount: number;
    genres: string[];
    similarArtists: Array<{ name: string; sharedGenres: string[] }>;
    totalDurationMs: number;
    albums: Array<{ album: string; trackCount: number; year: number | null }>;
    singlesAndEps: Array<{ album: string; trackCount: number; year: number | null }>;
    appearsOn: {
      id: number;
      createdAt: string;
      sizeBytes: number | null;
      title: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      residency: string;
      location?: string | null;
      albumArtist?: string;
      composer?: string;
      genre?: string;
      year?: number | null;
      trackNo?: number | null;
      discNo?: number | null;
      rating?: number;
      bpm?: number | null;
      musicalKey?: string;
      extendedMetadata?: unknown;
      loudnessLufs?: number | null;
      energy?: number | null;
      danceability?: number | null;
      valence?: number | null;
      playCount?: number;
      bitrateKbps?: number | null;
      downloaded?: boolean;
      explicit?: boolean;
    }[];
  } | null;
  artworkCacheStats: {
    entries: number;
    bytes: number;
    maxBytes: number;
    searchCache: { entries: number; bytes: number; evictions: number };
  };
  autoTagCandidates: {
    candidates: {
      title: string;
      artist: string;
      album: string;
      year: number | null;
      label: string;
      barcode: string;
      score: number;
      releaseId: string;
      catalogueNumber: string;
      recordingId: string;
      artistId: string;
      isrcs: string[];
      coverArtUrl: string | null;
    }[];
    attribution: string;
  };
  automationEvents: {
    events: {
      id: string;
      data: Record<string, unknown>;
      createdAt: string;
      type: MusicAutomationEventType;
    }[];
    deliveries: {
      status: 'delivered' | 'failed';
      eventId: string;
      error: string;
      type: MusicAutomationEventType;
      hookId: string;
      httpStatus: number | null;
      attemptedAt: string;
    }[];
  };
  automationHooks: {
    id: string;
    name: string;
    url: string;
    events: (
      | 'track.change'
      | 'playlist.created'
      | 'playlist.updated'
      | 'playlist.deleted'
      | 'queue.changed'
      | 'automation.test'
    )[];
    hasSecret: boolean;
    createdAt: string;
  }[];
  automixPlan: {
    tracks: {
      id: number;
      title: string;
      artist: string;
      durationMs: number | null;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      energy: number | null;
      favourite?: boolean;
      rating?: number;
      introSilenceSec?: number | null;
      outroSilenceSec?: number | null;
    }[];
    analysedTracks: number;
    libraryTracks: number;
    totalDurationMs: number;
    transitions: {
      curve: 'equal-power' | 'linear' | 's-curve';
      crossfadeSec: number;
      score: number;
      fromId: number;
      toId: number;
      keyRelation: KeyRelation;
      bpmDeltaPct: number | null;
      tempoAdjustPct: number | null;
      energyDelta: number | null;
      loudnessDeltaDb: number | null;
      startBeforeEndSec: number;
    }[];
    averageScore: number;
  };
  automixSavePlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds?: unknown;
    rules?: unknown;
    details?: unknown;
  };
  autoplaySimilar: {
    track: {
      id: number;
      title: string;
      artist: string;
      album: string;
      artworkUrl: string | null;
      previewUrl: string | null;
      durationMs: number | null;
      residency: string;
    };
    score: number;
    reasons: string[];
  }[];
  backupLibrary: {
    version: 1;
    format: 'dockflow-music-backup';
    tracks: {
      sizeBytes: number | null;
      title: string;
      source: string;
      key: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      residency: string;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      objectName: string | null;
    }[];
    playlists: { name: string; kind: string; trackKeys: string[]; rules?: unknown }[];
    exportedAt: string;
  };
  blockAccount: { blocked: boolean };
  browsingArtists: {
    name: string;
    artworkUrl: string | null;
    trackCount: number;
    totalDurationMs: number;
    albumCount: number;
  }[];
  catalogueAlbum: {
    date: string;
    id: string;
    status: string;
    title: string;
    artist: string;
    artworkUrl: string;
    tracks: {
      title: string;
      artist: string;
      position: number;
      medium: number;
      recordingId: string;
      lengthMs: number | null;
    }[];
    country: string;
    label: string;
    barcode: string;
    catalogueNumber: string;
    packaging: string;
    totalLengthMs: number | null;
  } | null;
  catalogueArtist:
    | {
        artist: null;
        candidates: {
          id: string;
          name: string;
          type: string;
          tags: string[];
          country: string;
          area: string;
          aliases: string[];
          ended: boolean;
          score: number | null;
          sortName: string;
          beginYear: string;
          endYear: string;
          disambiguation: string;
        }[];
        discography: {
          album: {
            id: string;
            title: string;
            year: number | null;
            group: 'album' | 'single' | 'ep' | 'other';
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
          }[];
          other: {
            id: string;
            title: string;
            year: number | null;
            group: 'album' | 'single' | 'ep' | 'other';
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
          }[];
          single: {
            id: string;
            title: string;
            year: number | null;
            group: 'album' | 'single' | 'ep' | 'other';
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
          }[];
          ep: {
            id: string;
            title: string;
            year: number | null;
            group: 'album' | 'single' | 'ep' | 'other';
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
          }[];
        };
      }
    | {
        artist: {
          id: string;
          name: string;
          type: string;
          tags: string[];
          country: string;
          area: string;
          aliases: string[];
          ended: boolean;
          score: number | null;
          sortName: string;
          beginYear: string;
          endYear: string;
          disambiguation: string;
        };
        candidates: {
          id: string;
          name: string;
          type: string;
          tags: string[];
          country: string;
          area: string;
          aliases: string[];
          ended: boolean;
          score: number | null;
          sortName: string;
          beginYear: string;
          endYear: string;
          disambiguation: string;
        }[];
        discography: {
          album: {
            id: string;
            title: string;
            year: number | null;
            group: 'album' | 'single' | 'ep' | 'other';
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
          }[];
          other: {
            id: string;
            title: string;
            year: number | null;
            group: 'album' | 'single' | 'ep' | 'other';
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
          }[];
          single: {
            id: string;
            title: string;
            year: number | null;
            group: 'album' | 'single' | 'ep' | 'other';
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
          }[];
          ep: {
            id: string;
            title: string;
            year: number | null;
            group: 'album' | 'single' | 'ep' | 'other';
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
          }[];
        };
      };
  catalogueProviders: {
    id: 'musicbrainz' | 'deezer' | 'itunes' | 'discogs' | 'lrclib';
    state: 'ready' | 'needs-key';
    note: string;
    env: string | null;
  }[];
  catalogueSearch: MusicCatalogueTrack[];
  clearArtworkCache: { cleared: number };
  clearTranscodeCache: { clearedBytes: number; clearedFiles: number };
  clientSourceSync: {
    registered: number;
    registeredIds: number[];
    updated: number;
    markedMissing: number;
    restored: number;
    unchanged: number;
    skippedNonAudio: number;
  };
  clipExport: {
    sizeBytes: number;
    filename: string;
    mimeType: string;
    plan: {
      kind: ClipKind;
      durationSec: number;
      startSec: number;
      fadeInSec: number;
      fadeOutSec: number;
      normalise: boolean;
      capped: boolean;
    };
    contentBase64: string;
    savedTrackId: number | null;
  };
  collaborativePlaylists: {
    id: number;
    name: string;
    ownerId: string;
    access: PlaylistAccess;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackCount: number;
  }[];
  commentShare: { id: number; body: string };
  composerPage: {
    composer: string;
    trackCount: number;
    works: {
      tracks: {
        id: number;
        createdAt: string;
        sizeBytes: number | null;
        title: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        residency: string;
        location?: string | null;
        albumArtist?: string;
        composer?: string;
        genre?: string;
        year?: number | null;
        trackNo?: number | null;
        discNo?: number | null;
        rating?: number;
        bpm?: number | null;
        musicalKey?: string;
        extendedMetadata?: unknown;
        loudnessLufs?: number | null;
        energy?: number | null;
        danceability?: number | null;
        valence?: number | null;
        playCount?: number;
        bitrateKbps?: number | null;
        downloaded?: boolean;
        explicit?: boolean;
      }[];
      work: string;
    }[];
    recordings: {
      id: number;
      createdAt: string;
      sizeBytes: number | null;
      title: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      residency: string;
      location?: string | null;
      albumArtist?: string;
      composer?: string;
      genre?: string;
      year?: number | null;
      trackNo?: number | null;
      discNo?: number | null;
      rating?: number;
      bpm?: number | null;
      musicalKey?: string;
      extendedMetadata?: unknown;
      loudnessLufs?: number | null;
      energy?: number | null;
      danceability?: number | null;
      valence?: number | null;
      playCount?: number;
      bitrateKbps?: number | null;
      downloaded?: boolean;
      explicit?: boolean;
    }[];
  } | null;
  convertTrack: {
    sizeBytes: number;
    filename: string;
    mimeType: string;
    plan: {
      kind: ClipKind;
      durationSec: number;
      startSec: number;
      fadeInSec: number;
      fadeOutSec: number;
      normalise: boolean;
      capped: boolean;
    };
    contentBase64: string;
    savedTrackId: number | null;
  };
  copyMovePlan: {
    allowed: boolean;
    direction: 'client-to-server' | 'server-to-client' | 'unsupported';
    steps: string[];
    reasons: string[];
    requiresDeviceOnline: boolean;
    verifyHash: boolean;
  };
  createAutomationHook: {
    secret: string;
    id: string;
    name: string;
    url: string;
    events: (
      | 'track.change'
      | 'playlist.created'
      | 'playlist.updated'
      | 'playlist.deleted'
      | 'queue.changed'
      | 'automation.test'
    )[];
    hasSecret: boolean;
    createdAt: string;
  };
  createPlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds?: unknown;
    rules?: unknown;
    details?: unknown;
  };
  createShare: {
    token: string;
    kind: ShareKind;
    title: string;
    artist: string;
    album: string;
    artworkUrl: string | null;
    startSec: number;
    trackCount: number;
    visibility: string;
    revoked: boolean;
    expiresAt: string | null;
    createdAt: string;
    ownerId: string;
    ownerName: string;
    link: string;
  };
  createSmartPlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds: number[];
    rules?: unknown;
    details?: unknown;
  };
  dedupePlaylist: {
    playlist: {
      id: number;
      name: string;
      createdAt: string;
      updatedAt: string;
      userId: string;
      kind: string;
      workspaceId: string;
      schemaVersion: number;
      uuidId: string | null;
      trackIds?: unknown;
      rules?: unknown;
      details?: unknown;
    };
    removedCount: number;
  };
  deleteAutomationHook: { ok: boolean };
  deleteHistory: { deleted: number };
  deleteMyMusicData: { ok: boolean; tracksRemoved: number; filesRemoved: number };
  deletePlaylist: { ok: boolean } | { ok: boolean; trashed: boolean };
  deleteShareComment: { hidden: boolean };
  deviceCommand: { queued: boolean; online: boolean };
  deviceForget: { forgotten: boolean };
  deviceHeartbeat: {
    commands: {
      id: string;
      type: MusicDeviceCommandType;
      fromDeviceId: string;
      createdAtMs: number;
      volume?: number;
      transfer?: {
        repeat: 'off' | 'all' | 'one';
        contextLabel: string;
        positionSec: number;
        items: Array<{
          trackId: number | null;
          title: string;
          artist: string;
          artworkUrl: string | null;
          url: string | null;
          durationMs: number | null;
        }>;
        currentIndex: number;
        shuffle: boolean;
        volume: number;
        playing: boolean;
      };
      seekSec?: number;
    }[];
    serverTimeMs: number;
  };
  deviceSources: {
    sources: {
      id: string;
      mode: ClientSourceMode;
      name: string;
      permission: DevicePermission;
      deviceId: string;
      deviceName: string;
      trackCount: number;
      lastSeenAt: string | null;
      missingCount: number;
    }[];
  };
  devices: {
    deviceId: string;
    name: string;
    kind: MusicDeviceKind;
    online: boolean;
    lastSeenMs: number;
    state: {
      positionSec: number;
      trackId: number | null;
      title: string;
      artist: string;
      album: string;
      artworkUrl: string | null;
      playing: boolean;
      durationSec: number;
      volume: number;
      muted: boolean;
      queueLength: number;
      queueIndex: number;
      contextLabel: string;
      outputLabel: string;
      outputLatencyMs: number;
    };
  }[];
  duplicatePlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds?: unknown;
    rules?: unknown;
    details?: unknown;
  };
  dynamicMixes: {
    kind: DynamicMixKind;
    title: string;
    trackIds: number[];
    tracks: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      schemaVersion: number;
      sizeBytes: number | null;
      blobSha: string | null;
      uuidId: string | null;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      residency: string;
      location: string | null;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      truePeakDb: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      analyzedAt: string | null;
      lastPlayedAt: string | null;
      plays: number;
      externalRefs?: unknown;
      extendedMetadata?: unknown;
      fileMetadata?: unknown;
      analysis?: unknown;
    }[];
    external: {
      ref: string;
      title: string;
      source: string;
      artist: string;
      reason: string;
      album?: string;
      year?: number | null;
    }[];
    stats: { tracks: number; artists: number; durationMs: number; external: number };
    seed: string;
    subtitle: string;
    reasons: Record<number, string>;
    generatedFor: string;
  }[];
  enhancePlaylist: {
    trackId: number;
    reasons: string[];
    score: number;
    track?: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      schemaVersion: number;
      sizeBytes: number | null;
      blobSha: string | null;
      uuidId: string | null;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      residency: string;
      location: string | null;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      truePeakDb: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      analyzedAt: string | null;
      externalRefs?: unknown;
      extendedMetadata?: unknown;
      fileMetadata?: unknown;
      analysis?: unknown;
    };
  }[];
  enrichmentArtistPage:
    | {
        source: string | null;
        artist: null;
        bio: null;
        library: {
          artist: string;
          artworkUrl: string | null;
          plays: number;
          trackCount: number;
          genres: string[];
          years: { from: number | null; to: number | null };
          albums: {
            artist: string;
            album: string;
            artworkUrl: string | null;
            trackIds: number[];
            year: number | null;
            variant: ReleaseVariantKind;
            trackCount: number;
            badge: ExplicitBadge;
            baseTitle: string;
          }[];
          albumCount: number;
        };
        completeness: null;
        variants: {
          artist: string;
          variants: {
            artist: string;
            album: string;
            artworkUrl: string | null;
            trackIds: number[];
            year: number | null;
            variant: ReleaseVariantKind;
            trackCount: number;
            badge: ExplicitBadge;
            baseTitle: string;
          }[];
          displayTitle: string;
          baseTitle: string;
          preferredAlbum: string;
        }[];
        bioSource: null;
        imageUrl: string | null;
        imageSource: string | null;
        discography: never[];
        related: never[];
        similarLocal: {
          artist: string;
          score: number;
          trackCount: number;
          sharedGenres: string[];
        }[];
        topTracks: {
          track: {
            id: number;
            title: string;
            favourite: boolean;
            artist: string;
            album: string;
            artworkUrl: string | null;
            albumArtist: string;
            genre: string;
            year: number | null;
            rating: number;
          };
          plays: number;
          score: number;
          badge: ExplicitBadge;
        }[];
      }
    | {
        source: string | null;
        artist: {
          name: string;
          type: string;
          tags: string[];
          country: string;
          aliases: string[];
          ended: boolean;
          mbid: string;
          related: { name: string; mbid: string; relation: string }[];
          score: number;
          genres: string[];
          sortName: string;
          beginYear: number | null;
          endYear: number | null;
          disambiguation: string;
          wikidataId: string | null;
          wikipediaUrl: string | null;
          officialUrl: string | null;
        };
        bio: string | null;
        library: {
          artist: string;
          artworkUrl: string | null;
          plays: number;
          trackCount: number;
          genres: string[];
          years: { from: number | null; to: number | null };
          albums: {
            artist: string;
            album: string;
            artworkUrl: string | null;
            trackIds: number[];
            year: number | null;
            variant: ReleaseVariantKind;
            trackCount: number;
            badge: ExplicitBadge;
            baseTitle: string;
          }[];
          albumCount: number;
        };
        completeness: {
          missing: {
            title: string;
            year: number | null;
            mbid: string;
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
            baseTitle: string;
          }[];
          percent: number;
          total: number;
          owned: number;
        };
        variants: {
          artist: string;
          variants: {
            artist: string;
            album: string;
            artworkUrl: string | null;
            trackIds: number[];
            year: number | null;
            variant: ReleaseVariantKind;
            trackCount: number;
            badge: ExplicitBadge;
            baseTitle: string;
          }[];
          displayTitle: string;
          baseTitle: string;
          preferredAlbum: string;
        }[];
        bioSource: string | null;
        imageUrl: string | null;
        imageSource: string | null;
        discography: {
          ownedAlbum: string | null;
          mbid: string;
          title: string;
          baseTitle: string;
          primaryType: string;
          secondaryTypes: string[];
          firstReleaseDate: string;
          year: number | null;
        }[];
        related: { name: string; mbid: string; relation: string }[];
        similarLocal: {
          artist: string;
          score: number;
          trackCount: number;
          sharedGenres: string[];
        }[];
        topTracks: {
          track: {
            id: number;
            title: string;
            favourite: boolean;
            artist: string;
            album: string;
            artworkUrl: string | null;
            albumArtist: string;
            genre: string;
            year: number | null;
            rating: number;
          };
          plays: number;
          score: number;
          badge: ExplicitBadge;
        }[];
      };
  enrichmentOverview: {
    libraryTracks: number;
    artists: { artist: string; tracks: number; albums: number }[];
    variantGroups: {
      artist: string;
      variants: {
        artist: string;
        album: string;
        artworkUrl: string | null;
        trackIds: number[];
        year: number | null;
        variant: ReleaseVariantKind;
        trackCount: number;
        badge: ExplicitBadge;
        baseTitle: string;
      }[];
      displayTitle: string;
      baseTitle: string;
      preferredAlbum: string;
    }[];
    popular: {
      track: {
        id: number;
        title: string;
        favourite: boolean;
        artist: string;
        album: string;
        artworkUrl: string | null;
        albumArtist: string;
        genre: string;
        year: number | null;
        rating: number;
      };
      plays: number;
      score: number;
      badge: ExplicitBadge;
    }[];
    explicit: { explicit: number; clean: number };
  };
  episodeCaptions: {
    title: string;
    source: string;
    format: CaptionFormat;
    cues: { text: string; startSec: number; speaker: string; endSec: number }[];
  };
  exportHistory: { filename: string; count: number; content: string };
  exportLibrary: { filename: string; content: string };
  exportMyData: {
    version: 1;
    format: 'dockflow-music-export';
    tracks: unknown[];
    history: unknown[];
    shares: unknown[];
    favourites: unknown[];
    counts: Record<string, number>;
    stations: unknown[];
    playlists: unknown[];
    acquisitions: unknown[];
    podcastEpisodes: unknown[];
    podcastBookmarks: unknown[];
    exportedAt: string;
    podcasts: unknown[];
    queue?: unknown;
    socialProfile?: unknown;
  };
  exportPlaylist: { filename: string; content: string };
  exportPlaylistFile: { filename: string; content: string; count: number };
  filenamePattern: {
    preview: string;
    parsed: Partial<
      Record<
        | 'title'
        | 'artist'
        | 'album'
        | 'albumArtist'
        | 'composer'
        | 'genre'
        | 'year'
        | 'trackNo'
        | 'discNo',
        string | number
      >
    > | null;
  };
  folderTree: MusicFolderNode[];
  followAccount: { following: boolean };
  followedNewReleases: {
    alerts: (
      | { artist: string; mbid: string | null; releases: never[]; unavailable: boolean }
      | {
          artist: string;
          unavailable: boolean;
          mbid: string;
          releases: {
            title: string;
            year: number | null;
            mbid: string;
            primaryType: string;
            secondaryTypes: string[];
            firstReleaseDate: string;
            baseTitle: string;
          }[];
        }
    )[];
    checkedAt: string;
  };
  formatCatalogue: {
    profiles: {
      id: string;
      codec: 'copy' | 'libopus' | 'aac' | 'libmp3lame';
      label: string;
      mime: string;
      extension: string;
      bitrateKbps: number | null;
    }[];
    formats: {
      id: string;
      note: string;
      label: string;
      mime: string;
      route: PlaybackRoute;
      lossless: boolean;
      extensions: string[];
      codecs: string[];
    }[];
  };
  genrePage: {
    genre: string;
    artists: string[];
    trackCount: number;
    albums: Array<{ album: string; artist: string; trackCount: number }>;
    radioSeeds: {
      id: number;
      createdAt: string;
      sizeBytes: number | null;
      title: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      residency: string;
      location?: string | null;
      albumArtist?: string;
      composer?: string;
      genre?: string;
      year?: number | null;
      trackNo?: number | null;
      discNo?: number | null;
      rating?: number;
      bpm?: number | null;
      musicalKey?: string;
      extendedMetadata?: unknown;
      loudnessLufs?: number | null;
      energy?: number | null;
      danceability?: number | null;
      valence?: number | null;
      playCount?: number;
      bitrateKbps?: number | null;
      downloaded?: boolean;
      explicit?: boolean;
    }[];
  } | null;
  genreTree: { tree: MusicGenreNode[]; total: number };
  globalSearch: {
    tracks: {
      track: {
        id: number;
        title: string;
        source: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        residency: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        loudnessLufs: number | null;
        energy: number | null;
        danceability: number | null;
        valence: number | null;
        createdAtMs: number;
      };
      score: number;
      matchedOn: string;
    }[];
    facets: {
      genres: string[];
      sources: string[];
      years: { min: number | null; max: number | null };
    };
    playlists: {
      playlist: { id: number; name: string; kind: string; trackIds: number[] };
      score: number;
    }[];
    artists: Array<{ artist: string; trackCount: number; albumCount: number; score: number }>;
    albums: Array<{
      album: string;
      artist: string;
      trackCount: number;
      artworkUrl: string | null;
      score: number;
    }>;
  };
  history: {
    id: number;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    title: string;
    trackId: number | null;
    artist: string;
    album: string;
    artworkUrl: string | null;
    contextLabel: string;
    playedAt: string;
  }[];
  home: {
    libraryTracks: number;
    totalPlays: number;
    quickPicks: {
      id: number;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      residency: string;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      createdAtMs: number;
    }[];
    jumpBackIn: {
      id: number;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      residency: string;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      createdAtMs: number;
    }[];
    madeForYou: {
      track: {
        id: number;
        title: string;
        source: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        residency: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        loudnessLufs: number | null;
        energy: number | null;
        danceability: number | null;
        valence: number | null;
        createdAtMs: number;
      };
      reasons: string[];
      score: number;
    }[];
    becauseYouListened: {
      artist: string;
      tracks: {
        track: {
          id: number;
          title: string;
          source: string;
          favourite: boolean;
          format: string | null;
          artist: string;
          album: string;
          artworkUrl: string | null;
          durationMs: number | null;
          residency: string;
          albumArtist: string;
          composer: string;
          genre: string;
          year: number | null;
          rating: number;
          bpm: number | null;
          musicalKey: string;
          loudnessLufs: number | null;
          energy: number | null;
          danceability: number | null;
          valence: number | null;
          createdAtMs: number;
        };
        reasons: string[];
        score: number;
      }[];
    }[];
    newInLibrary: {
      id: number;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      residency: string;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      createdAtMs: number;
    }[];
  };
  identifyTrack: {
    durationSec: number;
    matches: {
      title: string | null;
      durationSec: number | null;
      artists: string[];
      score: number;
      recordingId: string | null;
      acoustId: string;
      releaseGroupTitles: string[];
    }[];
  };
  importPlaylistFile: {
    format: 'json' | 'text' | 'csv' | 'm3u' | 'xspf' | 'pls' | 'itunes-xml';
    created: {
      id: number;
      name: string;
      total: number;
      matchedCount: number;
      unmatchedCount: number;
    }[];
  };
  library: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string;
    schemaVersion: number;
    sizeBytes: number | null;
    blobSha: string | null;
    uuidId: string | null;
    title: string;
    source: string;
    favourite: boolean;
    format: string | null;
    artist: string;
    album: string;
    artworkUrl: string | null;
    durationMs: number | null;
    isrc: string | null;
    previewUrl: string | null;
    residency: string;
    location: string | null;
    albumArtist: string;
    composer: string;
    genre: string;
    year: number | null;
    trackNo: number | null;
    discNo: number | null;
    rating: number;
    bpm: number | null;
    musicalKey: string;
    loudnessLufs: number | null;
    truePeakDb: number | null;
    energy: number | null;
    danceability: number | null;
    valence: number | null;
    analyzedAt: string | null;
    externalRefs?: unknown;
    extendedMetadata?: unknown;
    fileMetadata?: unknown;
    analysis?: unknown;
  }[];
  libraryHealth: {
    missing: {
      reasons: string[];
      suggestions: {
        sizeBytes: number | null;
        reasons: string[];
        score: number;
        objectName: string;
        durationMs?: number | null;
      }[];
      track?: {
        id: number;
        sizeBytes: number | null;
        title: string;
        source: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        isrc: string | null;
        residency: string;
        location: string | null;
        rating: number;
      };
    }[];
    summary: {
      total: number;
      ok: number;
      missing: number;
      corrupt: number;
      remote: number;
      clientUnverified: number;
      duplicateGroups: number;
      reclaimableBytes: number;
      orphanObjects: number;
      deepProbed: boolean;
    };
    usage: {
      totalBytes: number;
      quotaBytes: number | null;
      serverBytes: number;
      totalTracks: number;
      bySource: { source: string; residency: string; tracks: number; bytes: number }[];
      quotaFraction: number | null;
      overQuota: boolean;
    };
    duplicates: {
      key: string;
      trackIds: number[];
      tracks: ({
        id: number;
        sizeBytes: number | null;
        title: string;
        source: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        isrc: string | null;
        residency: string;
        location: string | null;
        rating: number;
      } | null)[];
      reason: 'isrc' | 'metadata';
      reclaimableBytes: number;
      keepBestId: number;
      scores: { trackId: number; reasons: string[]; score: number }[];
    }[];
    quarantine: {
      reasons: string[];
      track?: {
        id: number;
        sizeBytes: number | null;
        title: string;
        source: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        isrc: string | null;
        residency: string;
        location: string | null;
        rating: number;
      };
    }[];
  };
  libraryPage: {
    tracks: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      schemaVersion: number;
      sizeBytes: number | null;
      blobSha: string | null;
      uuidId: string | null;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      residency: string;
      location: string | null;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      truePeakDb: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      analyzedAt: string | null;
      externalRefs?: unknown;
      extendedMetadata?: unknown;
      fileMetadata?: unknown;
      analysis?: unknown;
    }[];
    limit: number;
    nextCursor: string | null;
    total: number;
    cached: boolean;
    elapsedMs: number;
  };
  libraryRootStatus: { path: string; exists: boolean; isDirectory: boolean; audioFiles: number };
  librarySourceCatalogue: {
    sources: {
      kind: LibrarySourceKind;
      status: 'ready' | 'config-validated';
      note: string;
      label: string;
      mirror: boolean;
      recursive: boolean;
      watch: boolean;
      resumable: boolean;
      requiredFields: string[];
    }[];
    totalTracks: number;
    byResidency: Record<string, number>;
    bySource: Record<string, number>;
  };
  likeShare: { likes: number; likedByMe: boolean };
  lyrics: MusicLyrics | null;
  mergePlaylists: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds?: unknown;
    rules?: unknown;
    details?: unknown;
  };
  mixtapeExport: {
    sizeBytes: number;
    title: string;
    filename: string;
    mimeType: string;
    skipped: { id: number; title: string; reason: string }[];
    contentBase64: string;
    chapters: { title: string; artist: string; startSec: number; index: number; endSec: number }[];
    crossfadeSec: number;
    totalSec: number;
    chaptersEmbedded: boolean;
    cueSheet: string;
  };
  movePlaylistPositions: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackIds?: unknown;
    rules?: unknown;
  };
  myShares: {
    likes: number;
    token: string;
    kind: ShareKind;
    title: string;
    artist: string;
    album: string;
    artworkUrl: string | null;
    startSec: number;
    trackCount: number;
    visibility: string;
    revoked: boolean;
    expiresAt: string | null;
    createdAt: string;
    ownerId: string;
    ownerName: string;
    link: string;
  }[];
  nowPlaying: {
    devices: {
      deviceId: string;
      name: string;
      kind: MusicDeviceKind;
      online: boolean;
      lastSeenMs: number;
      state: {
        positionSec: number;
        trackId: number | null;
        title: string;
        artist: string;
        album: string;
        artworkUrl: string | null;
        playing: boolean;
        durationSec: number;
        volume: number;
        muted: boolean;
        queueLength: number;
        queueIndex: number;
        contextLabel: string;
        outputLabel: string;
        outputLatencyMs: number;
      };
    }[];
    current: { trackId: number | null; title: string; artist: string } | null;
    queueLength: number;
    currentIndex: number;
    contextLabel: string;
    shuffle: boolean;
    repeat: string;
    playing: boolean;
    positionSec: number;
    durationSec: number;
    volume: number | null;
    device: { deviceId: string; name: string; online: boolean } | null;
    devicesOnline: number;
  };
  offlineCollections: {
    kind: OfflineScopeKind;
    key: string;
    trackIds: number[];
    label: string;
    totalBytes: Record<OfflineQuality, number>;
    downloadableIds: number[];
  }[];
  offlinePlan: {
    items: {
      url: string;
      title: string;
      trackId: number;
      artist: string;
      album: string;
      estimatedBytes: number;
    }[];
    label: string;
    quality: 'normal' | 'low' | 'high' | 'original';
    skipped: Array<{ trackId: number; title: string; reason: 'not-server-resident' }>;
    totalBytes: number;
  };
  offlineStorage: {
    libraryBytes: number;
    trackCount: number;
    byResidency: { bytes: number; tracks: number; residency: string }[];
    byFormat: { bytes: number; tracks: number; format: string }[];
    transcodeCache: { bytes: number; files: number };
  };
  performanceCatalogue: {
    budgets: {
      readonly searchMs: 100;
      readonly playbackStartMs: 300;
      readonly virtualiseAboveRows: 60;
      readonly libraryPageMax: 200;
      readonly scanChunkMax: 250;
      readonly artworkCacheMaxBytes: number;
      readonly searchCacheMaxEntries: 128;
      readonly searchCacheMaxBytes: number;
      readonly searchCacheTtlMs: 5000;
    };
    artworkThumbnailSizes: readonly [64, 128, 256, 512];
    searchCache: { entries: number; bytes: number; evictions: number };
  };
  playbackControl: {
    queued: boolean;
    action: 'next' | 'toggle' | 'previous' | 'volume' | 'play' | 'pause' | 'seek';
    device: { deviceId: string; name: string; online: boolean };
  };
  playlistFolders: {
    tree: {
      folders: { path: string; name: string; children: any[]; playlistIds: number[] }[];
      rootIds: number[];
    };
    playlists: {
      id: number;
      name: string;
      kind: string;
      details: {
        deletedAt: string | null;
        folder: string;
        pinned: boolean;
        description: string;
        visibility: PlaylistVisibility;
        history: {
          at: string;
          name: string;
          actorId: string;
          action: string;
          trackIds: number[];
        }[];
        coverUrl: string | null;
        activity: { at: string; actorId: string; action: string; detail: string }[];
        collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
      };
      trackCount: number;
    }[];
  };
  playlistHistory: {
    history: {
      index: number;
      diff: { added: number[]; removed: number[]; reordered: boolean } | null;
      at: string;
      action: string;
      actorId: string;
      name: string;
      trackIds: number[];
    }[];
    activity: { at: string; actorId: string; action: string; detail: string }[];
  };
  playlistPage: {
    id: number;
    name: string;
    ownerId: string;
    kind: string;
    page: {
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      stats: ReturnType<typeof playlistStats> & {
        artistCount: number;
        albumCount: number;
        genres: string[];
        decades: number[];
      };
      coverUrl: string | null;
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
      collageUrls: string[];
    };
    access: 'viewer' | 'editor' | 'owner';
    trackIds: number[];
    tracks: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      schemaVersion: number;
      sizeBytes: number | null;
      blobSha: string | null;
      uuidId: string | null;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      residency: string;
      location: string | null;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      truePeakDb: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      analyzedAt: string | null;
      externalRefs?: unknown;
      extendedMetadata?: unknown;
      fileMetadata?: unknown;
      analysis?: unknown;
    }[];
    trash: { trashed: boolean; daysLeft: number; purgeable: boolean };
  };
  playlistRadio: { trackIds: number[] };
  playlistStats: {
    duplicateCount: number;
    kind: string;
    count: number;
    totalDurationMs: number;
    totalSizeBytes: number;
    losslessCount: number;
    artworkUrls: string[];
  };
  playlists: { items: MusicPlaylistRow[]; nextCursor: string | null };
  podcastAddBookmark: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string | null;
    uuidId: string | null;
    positionSec: number;
    episodeId: number;
    note: string;
  };
  podcastBookmarks: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string | null;
    uuidId: string | null;
    podcastId: number;
    positionSec: number;
    episodeId: number;
    note: string;
    episodeTitle: string;
  }[];
  podcastDeleteBookmark: { removed: number };
  podcastEpisodes: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    title: string;
    state: 'played' | 'in-progress' | 'unplayed';
    description: string;
    podcastId: number;
    guid: string;
    audioUrl: string;
    audioType: string;
    durationSec: number | null;
    publishedAt: string | null;
    episodeNo: number | null;
    seasonNo: number | null;
    chaptersUrl: string;
    transcriptUrl: string;
    positionSec: number;
    played: boolean;
  }[];
  podcastExportOpml: { filename: string; content: string };
  podcastImportOpml: { imported: number; failed: number; total: number };
  podcastMarkPlayed: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    title: string;
    description: string;
    podcastId: number;
    guid: string;
    audioUrl: string;
    audioType: string;
    durationSec: number | null;
    publishedAt: string | null;
    episodeNo: number | null;
    seasonNo: number | null;
    chaptersUrl: string;
    transcriptUrl: string;
    positionSec: number;
    played: boolean;
  };
  podcastRefresh: {
    added: number;
    podcast: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      uuidId: string | null;
      title: string;
      artworkUrl: string;
      feedUrl: string;
      author: string;
      description: string;
      language: string;
      website: string;
      lastFetchedAt: string | null;
    };
    existed: boolean;
  };
  podcastRefreshAll: { refreshed: number; failed: number; added: number };
  podcastSearch: {
    title: string;
    artworkUrl: string;
    genre: string;
    feedUrl: string;
    author: string;
    episodeCount: number;
  }[];
  podcastSubscribe: {
    added: number;
    podcast: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      uuidId: string | null;
      title: string;
      artworkUrl: string;
      feedUrl: string;
      author: string;
      description: string;
      language: string;
      website: string;
      lastFetchedAt: string | null;
    };
    existed: boolean;
  };
  podcastSubscriptions: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    title: string;
    artworkUrl: string;
    feedUrl: string;
    author: string;
    description: string;
    language: string;
    website: string;
    lastFetchedAt: string | null;
    episodeCount: number;
    unplayedCount: number;
    latestAt: string | null;
  }[];
  podcastUnsubscribe: { removed: number };
  podcastUpdateProgress: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    title: string;
    description: string;
    podcastId: number;
    guid: string;
    audioUrl: string;
    audioType: string;
    durationSec: number | null;
    publishedAt: string | null;
    episodeNo: number | null;
    seasonNo: number | null;
    chaptersUrl: string;
    transcriptUrl: string;
    positionSec: number;
    played: boolean;
  };
  portableExport: {
    label: string;
    quality: 'normal' | 'low' | 'high' | 'original';
    entries: { trackId: number; path: string; url: string }[];
    playlistFilename: string;
    playlist: string;
    skipped: number;
  };
  previewPlaylistImport: {
    format: 'json' | 'text' | 'csv' | 'm3u' | 'xspf' | 'pls' | 'itunes-xml';
    playlists: {
      name: string | null;
      total: number;
      matchedCount: number;
      unmatchedCount: number;
      matches: {
        title: string;
        artist: string;
        trackId: number | null;
        confidence: number;
        method: PlaylistMatchMethod | null;
      }[];
      unmatched: { title: string; artist: string; album: string }[];
    }[];
  };
  previewSmartPlaylist: { count: number; trackIds: number[] };
  privacyCatalogue: {
    upload: { maxBytes: number; extensions: string[] };
    account: { tracks: number; playlists: number; historyEntries: number };
    licences: {
      id: string;
      name: string;
      licence: string;
      attribution: string;
      shownToUser: string;
    }[];
    protections: string[];
    rateLimits: {
      provider: string;
      perMinute: number;
      burst: number;
      tokens: number;
      blockedForMs: number;
    }[];
  };
  purgePlaylist: { ok: boolean };
  queue: {
    repeat: string;
    updatedAt: string;
    userId: string;
    workspaceId: string;
    schemaVersion: number;
    contextLabel: string;
    currentIndex: number;
    shuffle: boolean;
    items?: unknown;
  };
  radioAddStation: {
    id: number;
    name: string;
    createdAt: string;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    source: string;
    tags: string;
    favourite: boolean;
    language: string;
    streamUrl: string;
    homepage: string;
    favicon: string;
    country: string;
    codec: string;
    bitrate: number;
    externalId: string;
    playCount: number;
    lastPlayedAt: string | null;
    hls: boolean;
    existed: boolean;
  };
  radioNowPlaying: {
    station: string;
    title: string | null;
    artist: string;
    codec: string;
    bitrate: number;
  };
  radioRecordPlay: {
    id: number;
    name: string;
    createdAt: string;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    source: string;
    tags: string;
    favourite: boolean;
    language: string;
    streamUrl: string;
    homepage: string;
    favicon: string;
    country: string;
    codec: string;
    bitrate: number;
    externalId: string;
    playCount: number;
    lastPlayedAt: string | null;
  };
  radioRemoveStation: { removed: number };
  radioSearch: {
    name: string;
    source: 'radio-browser';
    tags: string;
    language: string;
    streamUrl: string;
    homepage: string;
    favicon: string;
    country: string;
    codec: string;
    bitrate: number;
    externalId: string;
    votes: number;
    clickCount: number;
    lastCheckOk: boolean;
  }[];
  radioSeeded: {
    kind: 'artist' | 'genre' | 'song' | 'mood';
    seed: string;
    picks: {
      id: number;
      title: string;
      favourite: boolean;
      artist: string;
      artworkUrl: string | null;
      genre: string;
      rating: number;
      bpm: number | null;
      energy: number | null;
      reason: string;
      score: number;
    }[];
    endless: boolean;
    moods: string[];
  };
  radioStations: {
    id: number;
    name: string;
    createdAt: string;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    source: string;
    tags: string;
    favourite: boolean;
    language: string;
    streamUrl: string;
    homepage: string;
    favicon: string;
    country: string;
    codec: string;
    bitrate: number;
    externalId: string;
    playCount: number;
    lastPlayedAt: string | null;
    hls: boolean;
  }[];
  radioToggleFavourite: {
    id: number;
    name: string;
    createdAt: string;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    source: string;
    tags: string;
    favourite: boolean;
    language: string;
    streamUrl: string;
    homepage: string;
    favicon: string;
    country: string;
    codec: string;
    bitrate: number;
    externalId: string;
    playCount: number;
    lastPlayedAt: string | null;
  };
  recordPlay: {
    id: number;
    userId: string;
    workspaceId: string;
    uuidId: string | null;
    title: string;
    trackId: number | null;
    artist: string;
    album: string;
    artworkUrl: string | null;
    contextLabel: string;
    playedAt: string;
    scrobble: {
      status: 'submitted' | 'skipped' | 'failed';
      service: ScrobbleService;
      message: string | null;
    }[];
  };
  refreshTrackFileMetadata: {
    fileMetadata: MetadataFieldMap;
    undo: {
      id: number;
      sizeBytes: number | null;
      format: string | null;
      artworkUrl: string | null;
      location: string | null;
      extendedMetadata: Record<string, unknown>;
      fileMetadata: Record<string, unknown> | null;
      core: {
        title: string;
        artist: string;
        album: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        isrc: string | null;
      };
    }[];
    applied: boolean;
    conflicts: {
      field: string;
      fileValue: string | number | boolean | string[] | null;
      databaseValue: string | number | boolean | string[] | null;
    }[];
  };
  registerClientTrack: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string;
    schemaVersion: number;
    sizeBytes: number | null;
    blobSha: string | null;
    uuidId: string | null;
    title: string;
    source: string;
    favourite: boolean;
    format: string | null;
    artist: string;
    album: string;
    artworkUrl: string | null;
    durationMs: number | null;
    isrc: string | null;
    previewUrl: string | null;
    residency: string;
    location: string | null;
    albumArtist: string;
    composer: string;
    genre: string;
    year: number | null;
    trackNo: number | null;
    discNo: number | null;
    rating: number;
    bpm: number | null;
    musicalKey: string;
    loudnessLufs: number | null;
    truePeakDb: number | null;
    energy: number | null;
    danceability: number | null;
    valence: number | null;
    analyzedAt: string | null;
    externalRefs?: unknown;
    extendedMetadata?: unknown;
    fileMetadata?: unknown;
    analysis?: unknown;
  };
  relinkTrack: {
    id: number;
    createdAt: string;
    userId: string;
    workspaceId: string;
    schemaVersion: number;
    sizeBytes: number | null;
    blobSha: string | null;
    uuidId: string | null;
    title: string;
    source: string;
    favourite: boolean;
    format: string | null;
    artist: string;
    album: string;
    artworkUrl: string | null;
    durationMs: number | null;
    isrc: string | null;
    previewUrl: string | null;
    residency: string;
    location: string | null;
    albumArtist: string;
    composer: string;
    genre: string;
    year: number | null;
    trackNo: number | null;
    discNo: number | null;
    rating: number;
    bpm: number | null;
    musicalKey: string;
    loudnessLufs: number | null;
    truePeakDb: number | null;
    energy: number | null;
    danceability: number | null;
    valence: number | null;
    analyzedAt: string | null;
    externalRefs?: unknown;
    extendedMetadata?: unknown;
    fileMetadata?: unknown;
    analysis?: unknown;
  };
  remoteBrowse: {
    tracks: {
      title: string;
      source: RemoteSourceId;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationSec: number | null;
      streamUrl: string | null;
      externalId: string;
      licence: string;
      attribution: string;
      pageUrl: string;
      licenceBadge: string | null;
      licenceUrl: string | null;
      downloadable: boolean;
      needsResolve: boolean;
    }[];
    sources: { source: RemoteSourceId; count: number; error: string }[];
  };
  remoteDownload: {
    title: string;
    artist: string;
    licence: string | null;
    jobId: number;
    trackIds: number[];
  };
  remoteResolve: {
    tracks: {
      title: string;
      source: RemoteSourceId;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationSec: number | null;
      streamUrl: string | null;
      externalId: string;
      licence: string;
      attribution: string;
      pageUrl: string;
      licenceBadge: string | null;
      licenceUrl: string | null;
      downloadable: boolean;
      needsResolve: boolean;
    }[];
  };
  remoteSearch: {
    tracks: {
      title: string;
      source: RemoteSourceId;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationSec: number | null;
      streamUrl: string | null;
      externalId: string;
      licence: string;
      attribution: string;
      pageUrl: string;
      licenceBadge: string | null;
      licenceUrl: string | null;
      downloadable: boolean;
      needsResolve: boolean;
    }[];
    sources: { source: RemoteSourceId; count: number; error: string }[];
  };
  remoteSources: {
    sources: {
      id: RemoteSourceId;
      name: string;
      kind: 'catalogue' | 'link-out';
      status: 'ready' | 'needs-key' | 'link-out';
      licenceModel: string;
      attribution: string;
      homepage: string;
      requiresEnv: string | null;
    }[];
    archiveCollections: readonly [
      { readonly id: 'audio'; readonly name: 'All audio' },
      { readonly id: 'opensource_audio'; readonly name: 'Community audio' },
      { readonly id: 'etree'; readonly name: 'Live Music Archive' },
      { readonly id: 'netlabels'; readonly name: 'Netlabels (CC)' },
      { readonly id: 'audio_music'; readonly name: 'Music, Arts & Culture' },
      { readonly id: 'georgeblood'; readonly name: '78 RPMs (public domain)' },
    ];
  };
  removeFromLibrary: { ok: boolean };
  removePlaylistPositions: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackIds?: unknown;
    rules?: unknown;
  };
  removeQuarantined: { removed: number };
  removeTrackLocation: {
    locations: {
      id: string;
      primary: boolean;
      kind: LocationKind;
      hash: string;
      sizeBytes: number | null;
      source: string;
      format: string | null;
      uri: string;
      lossless: boolean;
      bitrateKbps: number | null;
      deviceId: string;
      deviceName: string;
      availability: LocationAvailability;
      preferred: boolean;
      lastSeenAt: string | null;
    }[];
  };
  renameGenre: {
    undo: {
      id: number;
      sizeBytes: number | null;
      format: string | null;
      artworkUrl: string | null;
      location: string | null;
      extendedMetadata: Record<string, unknown>;
      fileMetadata: Record<string, unknown> | null;
      core: {
        title: string;
        artist: string;
        album: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        isrc: string | null;
      };
    }[];
    renamed: number;
  };
  renamePlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds?: unknown;
    rules?: unknown;
    details?: unknown;
  };
  reportShare: { reported: boolean };
  residencySummary: {
    tracks: {
      id: number;
      title: string;
      artist: string;
      album: string;
      locations: {
        id: string;
        primary: boolean;
        kind: LocationKind;
        hash: string;
        sizeBytes: number | null;
        source: string;
        format: string | null;
        uri: string;
        lossless: boolean;
        bitrateKbps: number | null;
        deviceId: string;
        deviceName: string;
        availability: LocationAvailability;
        preferred: boolean;
        lastSeenAt: string | null;
      }[];
      badges: {
        kinds: LocationKind[];
        playableHere: boolean;
        copyCount: number;
        preferredKind: LocationKind | null;
      };
    }[];
    usage: {
      quotaBytes: number | null;
      serverBytes: number;
      overQuota: boolean;
      byKind: Record<LocationKind, { tracks: number; copies: number; bytes: number }>;
      percentUsed: number | null;
      multiCopyTracks: number;
      unavailableTracks: number;
    };
  };
  resolveDuplicates: { keptTrackId: number; removed: number };
  resolveShare: {
    link: string;
    createdAt: string;
    ownerId: string;
    kind: ShareKind;
    title: string;
    expiresAt: string | null;
    artist: string;
    album: string;
    artworkUrl: string | null;
    token: string;
    startSec: number;
    tracks: {
      title: string;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      genre: string;
      year: number | null;
    }[];
    visibility: string;
    revoked: boolean;
    isOwner: boolean;
    comments: {
      id: number;
      body: string;
      authorId: string;
      authorName: string;
      createdAt: string;
      mine: boolean;
    }[];
    ownerName: string;
    likes: number;
    likedByMe: boolean;
    trackCount: number;
  };
  restoreLibrary: {
    created: number;
    skipped: number;
    relinked: number;
    playlistsCreated: number;
    playlistsSkipped: number;
  };
  restorePlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackIds?: unknown;
    rules?: unknown;
  };
  restorePlaylistVersion: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackIds?: unknown;
    rules?: unknown;
  };
  revokeShare: { revoked: boolean };
  saveDynamicMix: {
    mix: {
      kind: DynamicMixKind;
      title: string;
      trackIds: number[];
      tracks: {
        id: number;
        createdAt: string;
        userId: string;
        workspaceId: string;
        schemaVersion: number;
        sizeBytes: number | null;
        blobSha: string | null;
        uuidId: string | null;
        title: string;
        source: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        isrc: string | null;
        previewUrl: string | null;
        residency: string;
        location: string | null;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        loudnessLufs: number | null;
        truePeakDb: number | null;
        energy: number | null;
        danceability: number | null;
        valence: number | null;
        analyzedAt: string | null;
        lastPlayedAt: string | null;
        plays: number;
        externalRefs?: unknown;
        extendedMetadata?: unknown;
        fileMetadata?: unknown;
        analysis?: unknown;
      }[];
      external: {
        ref: string;
        title: string;
        source: string;
        artist: string;
        reason: string;
        album?: string;
        year?: number | null;
      }[];
      stats: { tracks: number; artists: number; durationMs: number; external: number };
      seed: string;
      subtitle: string;
      reasons: Record<number, string>;
      generatedFor: string;
    };
    playlist: {
      id: number;
      name: string;
      createdAt: string;
      updatedAt: string;
      userId: string;
      kind: string;
      workspaceId: string;
      schemaVersion: number;
      uuidId: string | null;
      trackIds?: unknown;
      rules?: unknown;
      details?: unknown;
    };
  };
  saveSharedToLibrary: {
    added: number;
    reused: number;
    playlistId: number | null;
    trackIds: number[];
  };
  scanHostFolder: {
    total: number;
    offset: number;
    processed: number;
    imported: number;
    trackIds: number[];
    errors: { file: string; message: string }[];
    nextOffset: number | null;
    done: boolean;
    percent: number;
  };
  setPlaylistCollaborators: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackIds?: unknown;
    rules?: unknown;
  };
  setPlaylistTracks: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds?: unknown;
    rules?: unknown;
    details?: unknown;
  };
  setPreferredLocation: {
    locations: {
      id: string;
      primary: boolean;
      kind: LocationKind;
      hash: string;
      sizeBytes: number | null;
      source: string;
      format: string | null;
      uri: string;
      lossless: boolean;
      bitrateKbps: number | null;
      deviceId: string;
      deviceName: string;
      availability: LocationAvailability;
      preferred: boolean;
      lastSeenAt: string | null;
    }[];
  };
  setQueue: {
    repeat: string;
    updatedAt: string;
    userId: string;
    workspaceId: string;
    schemaVersion: number;
    contextLabel: string;
    currentIndex: number;
    shuffle: boolean;
    items?: unknown;
  };
  setTrackArtwork: {
    undo: {
      id: number;
      sizeBytes: number | null;
      format: string | null;
      artworkUrl: string | null;
      location: string | null;
      extendedMetadata: Record<string, unknown>;
      fileMetadata: Record<string, unknown> | null;
      core: {
        title: string;
        artist: string;
        album: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        isrc: string | null;
      };
    }[];
    results: { id: number; ok: boolean; error?: string }[];
  };
  shareCard: { filename: string; pngBase64: string };
  smartPlaylistFromText: {
    name: string;
    trackIds: number[];
    rules: {
      match: 'all' | 'any';
      rules: { value: string | number | boolean; operator: SmartOperator; field: SmartField }[];
      limit: number | null;
      limitBy: SmartLimitBy;
    };
    count: number;
    playlist: { id: number; name: string } | null;
    explanations: string[];
  };
  snapshotSmartPlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds?: unknown;
    rules?: unknown;
    details?: unknown;
  };
  socialDirectory: {
    following: boolean;
    blocked: boolean;
    profilePublic: boolean;
    id: string;
    name: string;
    image: string | null;
  }[];
  socialProfile: {
    name: string;
    followerCount: number;
    followingCount: number;
    shareCount: number;
    profilePublic: boolean;
    showTopArtists: boolean;
    showRecentPlays: boolean;
    showPublicPlaylists: boolean;
    bio: string;
  };
  socialProfilePage: {
    id: string;
    name: string;
    image: string | null;
    profilePublic: boolean;
    bio: string;
    blocked: boolean;
    followerCount: number;
    followingCount: number;
    topArtists: { artist: string; plays: number }[];
    recentPlays: { title: string; artist: string; album: string; playedAt: string }[];
    publicPlaylists: {
      token: string;
      kind: ShareKind;
      title: string;
      artist: string;
      album: string;
      artworkUrl: string | null;
      startSec: number;
      trackCount: number;
      visibility: string;
      revoked: boolean;
      expiresAt: string | null;
      createdAt: string;
      ownerId: string;
      ownerName: string;
      link: string;
    }[];
    isFollowing: boolean;
    isSelf: boolean;
  };
  sortPlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    undo: { at: string; trackIds: number[]; direction: 'asc' | 'desc'; field: PlaylistSortField };
    trackIds?: unknown;
    rules?: unknown;
  };
  statistics: {
    totalSizeBytes: number;
    totalPlays: number;
    trackCount: number;
    byResidency: Record<string, number>;
    byFormat: Record<string, number>;
    mostPlayed: {
      track: {
        id: number;
        createdAt: string;
        userId: string;
        workspaceId: string;
        schemaVersion: number;
        sizeBytes: number | null;
        blobSha: string | null;
        uuidId: string | null;
        title: string;
        source: string;
        favourite: boolean;
        format: string | null;
        artist: string;
        album: string;
        artworkUrl: string | null;
        durationMs: number | null;
        isrc: string | null;
        previewUrl: string | null;
        residency: string;
        location: string | null;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        loudnessLufs: number | null;
        truePeakDb: number | null;
        energy: number | null;
        danceability: number | null;
        valence: number | null;
        analyzedAt: string | null;
        externalRefs?: unknown;
        extendedMetadata?: unknown;
        fileMetadata?: unknown;
        analysis?: unknown;
      };
      plays: number;
    }[];
    listening: {
      lastPlayedAt: string | null;
      period: MusicStatsPeriod;
      totalPlays: number;
      topTracks: { name: string; detail: string; share: number; plays: number }[];
      topArtists: { name: string; detail: string; share: number; plays: number }[];
      uniqueTracks: number;
      uniqueArtists: number;
      uniqueAlbums: number;
      listeningMs: number;
      topAlbums: { name: string; detail: string; share: number; plays: number }[];
      topGenres: { name: string; detail: string; share: number; plays: number }[];
      byHour: number[];
      byWeekday: number[];
      heatmap: number[][];
      currentStreakDays: number;
      longestStreakDays: number;
      activeDays: number;
      firstPlayedAt: string | null;
      taste: {
        topGenre: string | null;
        topGenreShare: number;
        averageBpm: number | null;
        averageYear: number | null;
        averageRating: number | null;
        favouriteShare: number;
        repeatShare: number;
      };
      milestones: Array<{ plays: number; reached: boolean }>;
    };
    recentlyPlayed: {
      id: number;
      userId: string;
      workspaceId: string;
      uuidId: string | null;
      title: string;
      trackId: number | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      contextLabel: string;
      playedAt: string;
    }[];
    recentlyAdded: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      schemaVersion: number;
      sizeBytes: number | null;
      blobSha: string | null;
      uuidId: string | null;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      residency: string;
      location: string | null;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      truePeakDb: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      analyzedAt: string | null;
      externalRefs?: unknown;
      extendedMetadata?: unknown;
      fileMetadata?: unknown;
      analysis?: unknown;
    }[];
    totalDurationMs: number;
    albumCount: number;
    artistCount: number;
    favouriteCount: number;
    byGenre: Record<string, number>;
    byDecade: Record<string, number>;
    ratedCount: number;
    averageRating: number;
  };
  syncManifest: {
    quality: 'normal' | 'low' | 'high' | 'original';
    generatedAt: string;
    trackCount: number;
    totalBytes: number;
    collections: {
      kind: OfflineScopeKind;
      key: string;
      label: string;
      trackCount: number;
      bytes: number;
    }[];
    note: string;
  };
  testAutomationHook: {
    status: 'delivered' | 'failed';
    eventId: string;
    error: string;
    type: MusicAutomationEventType;
    hookId: string;
    httpStatus: number | null;
    attemptedAt: string;
  } | null;
  toggleFavourite: { ok: boolean };
  trackFormatInfo: {
    sizeBytes: number | null;
    title: string;
    format: {
      id: string;
      note: string;
      label: string;
      mime: string;
      route: PlaybackRoute;
      lossless: boolean;
      extensions: string[];
      codecs: string[];
    } | null;
    trackId: number;
    durationMs: number | null;
    residency: string;
    codec: string | null;
    container: string | null;
    downloads: {
      profileId: string;
      label: string;
      url: string;
      estimatedBytes: number | null;
      warning: string | null;
    }[];
    bitDepth: number | null;
    channels: number | null;
    bitrateKbps: number | null;
    chapters: { title: string; startMs: number; endMs: number | null }[];
    channelLabel: string;
    downmixToStereo: boolean;
    badge: {
      kind: 'hi-res-lossless' | 'lossless' | 'lossy' | 'unknown';
      label: string;
      hiRes: boolean;
    };
    sampleRateHz: number | null;
  };
  trackMetadataDetail: {
    genre: { path: string[]; canonical: string; genres: string[] };
    fileMetadata: Record<string, unknown> | null;
    track: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      schemaVersion: number;
      sizeBytes: number | null;
      blobSha: string | null;
      uuidId: string | null;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      residency: string;
      location: string | null;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      truePeakDb: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      analyzedAt: string | null;
      externalRefs?: unknown;
      extendedMetadata?: unknown;
      fileMetadata?: unknown;
      analysis?: unknown;
    };
    conflicts: {
      field: string;
      fileValue: string | number | boolean | string[] | null;
      databaseValue: string | number | boolean | string[] | null;
    }[];
    extended: {
      label: string;
      barcode: string;
      copyright: string;
      artists: string[];
      replayGainTrackGainDb: number | null;
      replayGainTrackPeak: number | null;
      replayGainAlbumGainDb: number | null;
      replayGainAlbumPeak: number | null;
      catalogueNumber: string;
      compilation: boolean;
      work: string;
      movement: string;
      conductor: string;
      orchestra: string;
      soloist: string;
      artistSort: string;
      albumSort: string;
      titleSort: string;
      musicBrainzRecordingId: string;
      musicBrainzReleaseId: string;
      musicBrainzArtistId: string;
      tagPlayCount: number | null;
      lyrics: string;
      lyricsSynced: boolean;
      artworkSource: string;
      artworkObject: string;
      artistImageObject: string;
      bookletObjects: string[];
      genrePath: string[];
    };
    pictures: {
      description: string;
      codec: string;
      width: number | null;
      height: number | null;
      index: number;
    }[];
    splitArtists: string[];
    artistImageUrl: string | null;
    filenamePreview: string;
  };
  transferPlayback: { transferred: boolean; positionSec: number; targetOnline: boolean };
  trashPlaylist: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackIds?: unknown;
    rules?: unknown;
  };
  trashedPlaylists: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trash: { trashed: boolean; daysLeft: number; purgeable: boolean };
    trackIds?: unknown;
    rules?: unknown;
  }[];
  undoMetadataEdit: { restored: number };
  undoPlaylistSort: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackIds?: unknown;
    rules?: unknown;
  };
  updatePlaylistDetails: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    details: {
      deletedAt: string | null;
      folder: string;
      pinned: boolean;
      description: string;
      visibility: PlaylistVisibility;
      history: { at: string; name: string; actorId: string; action: string; trackIds: number[] }[];
      coverUrl: string | null;
      activity: { at: string; actorId: string; action: string; detail: string }[];
      collaborators: { name: string; role: CollaboratorRole; userId: string; addedAt: string }[];
    };
    trackIds?: unknown;
    rules?: unknown;
  };
  updateSmartPlaylistRules: {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    userId: string;
    kind: string;
    workspaceId: string;
    schemaVersion: number;
    uuidId: string | null;
    trackIds: number[];
    rules?: unknown;
    details?: unknown;
  };
  updateSocialProfile: {
    updatedAt: string;
    profilePublic: boolean;
    showTopArtists: boolean;
    showRecentPlays: boolean;
    showPublicPlaylists: boolean;
    bio: string;
  };
  updateTrackMetadata: {
    tracks: {
      id: number;
      createdAt: string;
      userId: string;
      workspaceId: string;
      schemaVersion: number;
      sizeBytes: number | null;
      blobSha: string | null;
      uuidId: string | null;
      title: string;
      source: string;
      favourite: boolean;
      format: string | null;
      artist: string;
      album: string;
      artworkUrl: string | null;
      durationMs: number | null;
      isrc: string | null;
      previewUrl: string | null;
      residency: string;
      location: string | null;
      albumArtist: string;
      composer: string;
      genre: string;
      year: number | null;
      trackNo: number | null;
      discNo: number | null;
      rating: number;
      bpm: number | null;
      musicalKey: string;
      loudnessLufs: number | null;
      truePeakDb: number | null;
      energy: number | null;
      danceability: number | null;
      valence: number | null;
      analyzedAt: string | null;
      externalRefs?: unknown;
      extendedMetadata?: unknown;
      fileMetadata?: unknown;
      analysis?: unknown;
    }[];
    undo: {
      id: number;
      sizeBytes: number | null;
      format: string | null;
      artworkUrl: string | null;
      location: string | null;
      extendedMetadata: Record<string, unknown>;
      fileMetadata: Record<string, unknown> | null;
      core: {
        title: string;
        artist: string;
        album: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        isrc: string | null;
      };
    }[];
    updated: number;
  };
  uploadToLibrary: { trackId: number };
  validateRemoteSource: {
    ok: boolean;
    kind: LibrarySourceKind;
    errors: string[];
    endpoints: string[];
    summary: string;
  };
  waveform: { peaks: any; residency: string };
  wishlistCheck: {
    entries: {
      title: string;
      state: 'owned' | 'wanted';
      key: string;
      artist: string;
      album: string;
      isrc: string | null;
      externalRefs: { provider: string; id: string; url: string }[];
      addedAt: number;
      note: string;
      providers: string[];
      ownedTrackId: number | null;
    }[];
    owned: number;
    wanted: number;
    newlyAvailable: {
      title: string;
      state: 'owned' | 'wanted';
      key: string;
      artist: string;
      album: string;
      isrc: string | null;
      externalRefs: { provider: string; id: string; url: string }[];
      addedAt: number;
      note: string;
      providers: string[];
      ownedTrackId: number | null;
    }[];
  };
  writeTrackTags: {
    undo: {
      id: number;
      sizeBytes: number | null;
      format: string | null;
      artworkUrl: string | null;
      location: string | null;
      extendedMetadata: Record<string, unknown>;
      fileMetadata: Record<string, unknown> | null;
      core: {
        title: string;
        artist: string;
        album: string;
        albumArtist: string;
        composer: string;
        genre: string;
        year: number | null;
        trackNo: number | null;
        discNo: number | null;
        rating: number;
        bpm: number | null;
        musicalKey: string;
        isrc: string | null;
      };
    }[];
    results: { id: number; ok: boolean; error?: string }[];
  };
  youtubeMatch: {
    id: string;
    title: string;
    channel: string;
    durationMs: number | null;
    url: string;
    score: number;
  }[];
}

export interface MusicApi {
  acquireFromLink: MusicMutationProcedure<
    MusicInputs['acquireFromLink'],
    MusicOutputs['acquireFromLink']
  >;
  activityFeed: MusicQueryProcedure<MusicInputs['activityFeed'], MusicOutputs['activityFeed']>;
  addToLibrary: MusicMutationProcedure<MusicInputs['addToLibrary'], MusicOutputs['addToLibrary']>;
  addToPlaylist: MusicMutationProcedure<
    MusicInputs['addToPlaylist'],
    MusicOutputs['addToPlaylist']
  >;
  addToPlaylistSelection: MusicMutationProcedure<
    MusicInputs['addToPlaylistSelection'],
    MusicOutputs['addToPlaylistSelection']
  >;
  addTrackLocation: MusicMutationProcedure<
    MusicInputs['addTrackLocation'],
    MusicOutputs['addTrackLocation']
  >;
  albumCredits: MusicQueryProcedure<MusicInputs['albumCredits'], MusicOutputs['albumCredits']>;
  albumPage: MusicQueryProcedure<MusicInputs['albumPage'], MusicOutputs['albumPage']>;
  analysisOverview: MusicQueryProcedure<
    MusicInputs['analysisOverview'],
    MusicOutputs['analysisOverview']
  >;
  analysisQueue: MusicQueryProcedure<MusicInputs['analysisQueue'], MusicOutputs['analysisQueue']>;
  analysisQueueControl: MusicMutationProcedure<
    MusicInputs['analysisQueueControl'],
    MusicOutputs['analysisQueueControl']
  >;
  analyzeLibrary: MusicMutationProcedure<
    MusicInputs['analyzeLibrary'],
    MusicOutputs['analyzeLibrary']
  >;
  applyAutoTag: MusicMutationProcedure<MusicInputs['applyAutoTag'], MusicOutputs['applyAutoTag']>;
  artistPage: MusicQueryProcedure<MusicInputs['artistPage'], MusicOutputs['artistPage']>;
  artworkCacheStats: MusicQueryProcedure<
    MusicInputs['artworkCacheStats'],
    MusicOutputs['artworkCacheStats']
  >;
  autoTagCandidates: MusicQueryProcedure<
    MusicInputs['autoTagCandidates'],
    MusicOutputs['autoTagCandidates']
  >;
  automationEvents: MusicQueryProcedure<
    MusicInputs['automationEvents'],
    MusicOutputs['automationEvents']
  >;
  automationHooks: MusicQueryProcedure<
    MusicInputs['automationHooks'],
    MusicOutputs['automationHooks']
  >;
  automixPlan: MusicQueryProcedure<MusicInputs['automixPlan'], MusicOutputs['automixPlan']>;
  automixSavePlaylist: MusicMutationProcedure<
    MusicInputs['automixSavePlaylist'],
    MusicOutputs['automixSavePlaylist']
  >;
  autoplaySimilar: MusicQueryProcedure<
    MusicInputs['autoplaySimilar'],
    MusicOutputs['autoplaySimilar']
  >;
  backupLibrary: MusicQueryProcedure<MusicInputs['backupLibrary'], MusicOutputs['backupLibrary']>;
  blockAccount: MusicMutationProcedure<MusicInputs['blockAccount'], MusicOutputs['blockAccount']>;
  browsingArtists: MusicQueryProcedure<
    MusicInputs['browsingArtists'],
    MusicOutputs['browsingArtists']
  >;
  catalogueAlbum: MusicQueryProcedure<
    MusicInputs['catalogueAlbum'],
    MusicOutputs['catalogueAlbum']
  >;
  catalogueArtist: MusicQueryProcedure<
    MusicInputs['catalogueArtist'],
    MusicOutputs['catalogueArtist']
  >;
  catalogueProviders: MusicQueryProcedure<
    MusicInputs['catalogueProviders'],
    MusicOutputs['catalogueProviders']
  >;
  catalogueSearch: MusicQueryProcedure<
    MusicInputs['catalogueSearch'],
    MusicOutputs['catalogueSearch']
  >;
  clearArtworkCache: MusicMutationProcedure<
    MusicInputs['clearArtworkCache'],
    MusicOutputs['clearArtworkCache']
  >;
  clearTranscodeCache: MusicMutationProcedure<
    MusicInputs['clearTranscodeCache'],
    MusicOutputs['clearTranscodeCache']
  >;
  clientSourceSync: MusicMutationProcedure<
    MusicInputs['clientSourceSync'],
    MusicOutputs['clientSourceSync']
  >;
  clipExport: MusicMutationProcedure<MusicInputs['clipExport'], MusicOutputs['clipExport']>;
  collaborativePlaylists: MusicQueryProcedure<
    MusicInputs['collaborativePlaylists'],
    MusicOutputs['collaborativePlaylists']
  >;
  commentShare: MusicMutationProcedure<MusicInputs['commentShare'], MusicOutputs['commentShare']>;
  composerPage: MusicQueryProcedure<MusicInputs['composerPage'], MusicOutputs['composerPage']>;
  convertTrack: MusicMutationProcedure<MusicInputs['convertTrack'], MusicOutputs['convertTrack']>;
  copyMovePlan: MusicQueryProcedure<MusicInputs['copyMovePlan'], MusicOutputs['copyMovePlan']>;
  createAutomationHook: MusicMutationProcedure<
    MusicInputs['createAutomationHook'],
    MusicOutputs['createAutomationHook']
  >;
  createPlaylist: MusicMutationProcedure<
    MusicInputs['createPlaylist'],
    MusicOutputs['createPlaylist']
  >;
  createShare: MusicMutationProcedure<MusicInputs['createShare'], MusicOutputs['createShare']>;
  createSmartPlaylist: MusicMutationProcedure<
    MusicInputs['createSmartPlaylist'],
    MusicOutputs['createSmartPlaylist']
  >;
  dedupePlaylist: MusicMutationProcedure<
    MusicInputs['dedupePlaylist'],
    MusicOutputs['dedupePlaylist']
  >;
  deleteAutomationHook: MusicMutationProcedure<
    MusicInputs['deleteAutomationHook'],
    MusicOutputs['deleteAutomationHook']
  >;
  deleteHistory: MusicMutationProcedure<
    MusicInputs['deleteHistory'],
    MusicOutputs['deleteHistory']
  >;
  deleteMyMusicData: MusicMutationProcedure<
    MusicInputs['deleteMyMusicData'],
    MusicOutputs['deleteMyMusicData']
  >;
  deletePlaylist: MusicMutationProcedure<
    MusicInputs['deletePlaylist'],
    MusicOutputs['deletePlaylist']
  >;
  deleteShareComment: MusicMutationProcedure<
    MusicInputs['deleteShareComment'],
    MusicOutputs['deleteShareComment']
  >;
  deviceCommand: MusicMutationProcedure<
    MusicInputs['deviceCommand'],
    MusicOutputs['deviceCommand']
  >;
  deviceForget: MusicMutationProcedure<MusicInputs['deviceForget'], MusicOutputs['deviceForget']>;
  deviceHeartbeat: MusicMutationProcedure<
    MusicInputs['deviceHeartbeat'],
    MusicOutputs['deviceHeartbeat']
  >;
  deviceSources: MusicQueryProcedure<MusicInputs['deviceSources'], MusicOutputs['deviceSources']>;
  devices: MusicQueryProcedure<MusicInputs['devices'], MusicOutputs['devices']>;
  duplicatePlaylist: MusicMutationProcedure<
    MusicInputs['duplicatePlaylist'],
    MusicOutputs['duplicatePlaylist']
  >;
  dynamicMixes: MusicQueryProcedure<MusicInputs['dynamicMixes'], MusicOutputs['dynamicMixes']>;
  enhancePlaylist: MusicQueryProcedure<
    MusicInputs['enhancePlaylist'],
    MusicOutputs['enhancePlaylist']
  >;
  enrichmentArtistPage: MusicQueryProcedure<
    MusicInputs['enrichmentArtistPage'],
    MusicOutputs['enrichmentArtistPage']
  >;
  enrichmentOverview: MusicQueryProcedure<
    MusicInputs['enrichmentOverview'],
    MusicOutputs['enrichmentOverview']
  >;
  episodeCaptions: MusicQueryProcedure<
    MusicInputs['episodeCaptions'],
    MusicOutputs['episodeCaptions']
  >;
  exportHistory: MusicMutationProcedure<
    MusicInputs['exportHistory'],
    MusicOutputs['exportHistory']
  >;
  exportLibrary: MusicMutationProcedure<
    MusicInputs['exportLibrary'],
    MusicOutputs['exportLibrary']
  >;
  exportMyData: MusicQueryProcedure<MusicInputs['exportMyData'], MusicOutputs['exportMyData']>;
  exportPlaylist: MusicMutationProcedure<
    MusicInputs['exportPlaylist'],
    MusicOutputs['exportPlaylist']
  >;
  exportPlaylistFile: MusicMutationProcedure<
    MusicInputs['exportPlaylistFile'],
    MusicOutputs['exportPlaylistFile']
  >;
  filenamePattern: MusicQueryProcedure<
    MusicInputs['filenamePattern'],
    MusicOutputs['filenamePattern']
  >;
  folderTree: MusicQueryProcedure<MusicInputs['folderTree'], MusicOutputs['folderTree']>;
  followAccount: MusicMutationProcedure<
    MusicInputs['followAccount'],
    MusicOutputs['followAccount']
  >;
  followedNewReleases: MusicQueryProcedure<
    MusicInputs['followedNewReleases'],
    MusicOutputs['followedNewReleases']
  >;
  formatCatalogue: MusicQueryProcedure<
    MusicInputs['formatCatalogue'],
    MusicOutputs['formatCatalogue']
  >;
  genrePage: MusicQueryProcedure<MusicInputs['genrePage'], MusicOutputs['genrePage']>;
  genreTree: MusicQueryProcedure<MusicInputs['genreTree'], MusicOutputs['genreTree']>;
  globalSearch: MusicQueryProcedure<MusicInputs['globalSearch'], MusicOutputs['globalSearch']>;
  history: MusicQueryProcedure<MusicInputs['history'], MusicOutputs['history']>;
  home: MusicQueryProcedure<MusicInputs['home'], MusicOutputs['home']>;
  identifyTrack: MusicMutationProcedure<
    MusicInputs['identifyTrack'],
    MusicOutputs['identifyTrack']
  >;
  importPlaylistFile: MusicMutationProcedure<
    MusicInputs['importPlaylistFile'],
    MusicOutputs['importPlaylistFile']
  >;
  library: MusicQueryProcedure<MusicInputs['library'], MusicOutputs['library']>;
  libraryHealth: MusicQueryProcedure<MusicInputs['libraryHealth'], MusicOutputs['libraryHealth']>;
  libraryPage: MusicQueryProcedure<MusicInputs['libraryPage'], MusicOutputs['libraryPage']>;
  libraryRootStatus: MusicQueryProcedure<
    MusicInputs['libraryRootStatus'],
    MusicOutputs['libraryRootStatus']
  >;
  librarySourceCatalogue: MusicQueryProcedure<
    MusicInputs['librarySourceCatalogue'],
    MusicOutputs['librarySourceCatalogue']
  >;
  likeShare: MusicMutationProcedure<MusicInputs['likeShare'], MusicOutputs['likeShare']>;
  lyrics: MusicQueryProcedure<MusicInputs['lyrics'], MusicOutputs['lyrics']>;
  mergePlaylists: MusicMutationProcedure<
    MusicInputs['mergePlaylists'],
    MusicOutputs['mergePlaylists']
  >;
  mixtapeExport: MusicMutationProcedure<
    MusicInputs['mixtapeExport'],
    MusicOutputs['mixtapeExport']
  >;
  movePlaylistPositions: MusicMutationProcedure<
    MusicInputs['movePlaylistPositions'],
    MusicOutputs['movePlaylistPositions']
  >;
  myShares: MusicQueryProcedure<MusicInputs['myShares'], MusicOutputs['myShares']>;
  nowPlaying: MusicQueryProcedure<MusicInputs['nowPlaying'], MusicOutputs['nowPlaying']>;
  offlineCollections: MusicQueryProcedure<
    MusicInputs['offlineCollections'],
    MusicOutputs['offlineCollections']
  >;
  offlinePlan: MusicQueryProcedure<MusicInputs['offlinePlan'], MusicOutputs['offlinePlan']>;
  offlineStorage: MusicQueryProcedure<
    MusicInputs['offlineStorage'],
    MusicOutputs['offlineStorage']
  >;
  performanceCatalogue: MusicQueryProcedure<
    MusicInputs['performanceCatalogue'],
    MusicOutputs['performanceCatalogue']
  >;
  playbackControl: MusicMutationProcedure<
    MusicInputs['playbackControl'],
    MusicOutputs['playbackControl']
  >;
  playlistFolders: MusicQueryProcedure<
    MusicInputs['playlistFolders'],
    MusicOutputs['playlistFolders']
  >;
  playlistHistory: MusicQueryProcedure<
    MusicInputs['playlistHistory'],
    MusicOutputs['playlistHistory']
  >;
  playlistPage: MusicQueryProcedure<MusicInputs['playlistPage'], MusicOutputs['playlistPage']>;
  playlistRadio: MusicQueryProcedure<MusicInputs['playlistRadio'], MusicOutputs['playlistRadio']>;
  playlistStats: MusicQueryProcedure<MusicInputs['playlistStats'], MusicOutputs['playlistStats']>;
  playlists: MusicQueryProcedure<MusicInputs['playlists'], MusicOutputs['playlists']>;
  podcastAddBookmark: MusicMutationProcedure<
    MusicInputs['podcastAddBookmark'],
    MusicOutputs['podcastAddBookmark']
  >;
  podcastBookmarks: MusicQueryProcedure<
    MusicInputs['podcastBookmarks'],
    MusicOutputs['podcastBookmarks']
  >;
  podcastDeleteBookmark: MusicMutationProcedure<
    MusicInputs['podcastDeleteBookmark'],
    MusicOutputs['podcastDeleteBookmark']
  >;
  podcastEpisodes: MusicQueryProcedure<
    MusicInputs['podcastEpisodes'],
    MusicOutputs['podcastEpisodes']
  >;
  podcastExportOpml: MusicMutationProcedure<
    MusicInputs['podcastExportOpml'],
    MusicOutputs['podcastExportOpml']
  >;
  podcastImportOpml: MusicMutationProcedure<
    MusicInputs['podcastImportOpml'],
    MusicOutputs['podcastImportOpml']
  >;
  podcastMarkPlayed: MusicMutationProcedure<
    MusicInputs['podcastMarkPlayed'],
    MusicOutputs['podcastMarkPlayed']
  >;
  podcastRefresh: MusicMutationProcedure<
    MusicInputs['podcastRefresh'],
    MusicOutputs['podcastRefresh']
  >;
  podcastRefreshAll: MusicMutationProcedure<
    MusicInputs['podcastRefreshAll'],
    MusicOutputs['podcastRefreshAll']
  >;
  podcastSearch: MusicQueryProcedure<MusicInputs['podcastSearch'], MusicOutputs['podcastSearch']>;
  podcastSubscribe: MusicMutationProcedure<
    MusicInputs['podcastSubscribe'],
    MusicOutputs['podcastSubscribe']
  >;
  podcastSubscriptions: MusicQueryProcedure<
    MusicInputs['podcastSubscriptions'],
    MusicOutputs['podcastSubscriptions']
  >;
  podcastUnsubscribe: MusicMutationProcedure<
    MusicInputs['podcastUnsubscribe'],
    MusicOutputs['podcastUnsubscribe']
  >;
  podcastUpdateProgress: MusicMutationProcedure<
    MusicInputs['podcastUpdateProgress'],
    MusicOutputs['podcastUpdateProgress']
  >;
  portableExport: MusicQueryProcedure<
    MusicInputs['portableExport'],
    MusicOutputs['portableExport']
  >;
  previewPlaylistImport: MusicMutationProcedure<
    MusicInputs['previewPlaylistImport'],
    MusicOutputs['previewPlaylistImport']
  >;
  previewSmartPlaylist: MusicMutationProcedure<
    MusicInputs['previewSmartPlaylist'],
    MusicOutputs['previewSmartPlaylist']
  >;
  privacyCatalogue: MusicQueryProcedure<
    MusicInputs['privacyCatalogue'],
    MusicOutputs['privacyCatalogue']
  >;
  purgePlaylist: MusicMutationProcedure<
    MusicInputs['purgePlaylist'],
    MusicOutputs['purgePlaylist']
  >;
  queue: MusicQueryProcedure<MusicInputs['queue'], MusicOutputs['queue']>;
  radioAddStation: MusicMutationProcedure<
    MusicInputs['radioAddStation'],
    MusicOutputs['radioAddStation']
  >;
  radioNowPlaying: MusicQueryProcedure<
    MusicInputs['radioNowPlaying'],
    MusicOutputs['radioNowPlaying']
  >;
  radioRecordPlay: MusicMutationProcedure<
    MusicInputs['radioRecordPlay'],
    MusicOutputs['radioRecordPlay']
  >;
  radioRemoveStation: MusicMutationProcedure<
    MusicInputs['radioRemoveStation'],
    MusicOutputs['radioRemoveStation']
  >;
  radioSearch: MusicQueryProcedure<MusicInputs['radioSearch'], MusicOutputs['radioSearch']>;
  radioSeeded: MusicQueryProcedure<MusicInputs['radioSeeded'], MusicOutputs['radioSeeded']>;
  radioStations: MusicQueryProcedure<MusicInputs['radioStations'], MusicOutputs['radioStations']>;
  radioToggleFavourite: MusicMutationProcedure<
    MusicInputs['radioToggleFavourite'],
    MusicOutputs['radioToggleFavourite']
  >;
  recordPlay: MusicMutationProcedure<MusicInputs['recordPlay'], MusicOutputs['recordPlay']>;
  refreshTrackFileMetadata: MusicMutationProcedure<
    MusicInputs['refreshTrackFileMetadata'],
    MusicOutputs['refreshTrackFileMetadata']
  >;
  registerClientTrack: MusicMutationProcedure<
    MusicInputs['registerClientTrack'],
    MusicOutputs['registerClientTrack']
  >;
  relinkTrack: MusicMutationProcedure<MusicInputs['relinkTrack'], MusicOutputs['relinkTrack']>;
  remoteBrowse: MusicQueryProcedure<MusicInputs['remoteBrowse'], MusicOutputs['remoteBrowse']>;
  remoteDownload: MusicMutationProcedure<
    MusicInputs['remoteDownload'],
    MusicOutputs['remoteDownload']
  >;
  remoteResolve: MusicQueryProcedure<MusicInputs['remoteResolve'], MusicOutputs['remoteResolve']>;
  remoteSearch: MusicQueryProcedure<MusicInputs['remoteSearch'], MusicOutputs['remoteSearch']>;
  remoteSources: MusicQueryProcedure<MusicInputs['remoteSources'], MusicOutputs['remoteSources']>;
  removeFromLibrary: MusicMutationProcedure<
    MusicInputs['removeFromLibrary'],
    MusicOutputs['removeFromLibrary']
  >;
  removePlaylistPositions: MusicMutationProcedure<
    MusicInputs['removePlaylistPositions'],
    MusicOutputs['removePlaylistPositions']
  >;
  removeQuarantined: MusicMutationProcedure<
    MusicInputs['removeQuarantined'],
    MusicOutputs['removeQuarantined']
  >;
  removeTrackLocation: MusicMutationProcedure<
    MusicInputs['removeTrackLocation'],
    MusicOutputs['removeTrackLocation']
  >;
  renameGenre: MusicMutationProcedure<MusicInputs['renameGenre'], MusicOutputs['renameGenre']>;
  renamePlaylist: MusicMutationProcedure<
    MusicInputs['renamePlaylist'],
    MusicOutputs['renamePlaylist']
  >;
  reportShare: MusicMutationProcedure<MusicInputs['reportShare'], MusicOutputs['reportShare']>;
  residencySummary: MusicQueryProcedure<
    MusicInputs['residencySummary'],
    MusicOutputs['residencySummary']
  >;
  resolveDuplicates: MusicMutationProcedure<
    MusicInputs['resolveDuplicates'],
    MusicOutputs['resolveDuplicates']
  >;
  resolveShare: MusicQueryProcedure<MusicInputs['resolveShare'], MusicOutputs['resolveShare']>;
  restoreLibrary: MusicMutationProcedure<
    MusicInputs['restoreLibrary'],
    MusicOutputs['restoreLibrary']
  >;
  restorePlaylist: MusicMutationProcedure<
    MusicInputs['restorePlaylist'],
    MusicOutputs['restorePlaylist']
  >;
  restorePlaylistVersion: MusicMutationProcedure<
    MusicInputs['restorePlaylistVersion'],
    MusicOutputs['restorePlaylistVersion']
  >;
  revokeShare: MusicMutationProcedure<MusicInputs['revokeShare'], MusicOutputs['revokeShare']>;
  saveDynamicMix: MusicMutationProcedure<
    MusicInputs['saveDynamicMix'],
    MusicOutputs['saveDynamicMix']
  >;
  saveSharedToLibrary: MusicMutationProcedure<
    MusicInputs['saveSharedToLibrary'],
    MusicOutputs['saveSharedToLibrary']
  >;
  scanHostFolder: MusicMutationProcedure<
    MusicInputs['scanHostFolder'],
    MusicOutputs['scanHostFolder']
  >;
  setPlaylistCollaborators: MusicMutationProcedure<
    MusicInputs['setPlaylistCollaborators'],
    MusicOutputs['setPlaylistCollaborators']
  >;
  setPlaylistTracks: MusicMutationProcedure<
    MusicInputs['setPlaylistTracks'],
    MusicOutputs['setPlaylistTracks']
  >;
  setPreferredLocation: MusicMutationProcedure<
    MusicInputs['setPreferredLocation'],
    MusicOutputs['setPreferredLocation']
  >;
  setQueue: MusicMutationProcedure<MusicInputs['setQueue'], MusicOutputs['setQueue']>;
  setTrackArtwork: MusicMutationProcedure<
    MusicInputs['setTrackArtwork'],
    MusicOutputs['setTrackArtwork']
  >;
  shareCard: MusicMutationProcedure<MusicInputs['shareCard'], MusicOutputs['shareCard']>;
  smartPlaylistFromText: MusicMutationProcedure<
    MusicInputs['smartPlaylistFromText'],
    MusicOutputs['smartPlaylistFromText']
  >;
  snapshotSmartPlaylist: MusicMutationProcedure<
    MusicInputs['snapshotSmartPlaylist'],
    MusicOutputs['snapshotSmartPlaylist']
  >;
  socialDirectory: MusicQueryProcedure<
    MusicInputs['socialDirectory'],
    MusicOutputs['socialDirectory']
  >;
  socialProfile: MusicQueryProcedure<MusicInputs['socialProfile'], MusicOutputs['socialProfile']>;
  socialProfilePage: MusicQueryProcedure<
    MusicInputs['socialProfilePage'],
    MusicOutputs['socialProfilePage']
  >;
  sortPlaylist: MusicMutationProcedure<MusicInputs['sortPlaylist'], MusicOutputs['sortPlaylist']>;
  statistics: MusicQueryProcedure<MusicInputs['statistics'], MusicOutputs['statistics']>;
  syncManifest: MusicQueryProcedure<MusicInputs['syncManifest'], MusicOutputs['syncManifest']>;
  testAutomationHook: MusicMutationProcedure<
    MusicInputs['testAutomationHook'],
    MusicOutputs['testAutomationHook']
  >;
  toggleFavourite: MusicMutationProcedure<
    MusicInputs['toggleFavourite'],
    MusicOutputs['toggleFavourite']
  >;
  trackFormatInfo: MusicQueryProcedure<
    MusicInputs['trackFormatInfo'],
    MusicOutputs['trackFormatInfo']
  >;
  trackMetadataDetail: MusicQueryProcedure<
    MusicInputs['trackMetadataDetail'],
    MusicOutputs['trackMetadataDetail']
  >;
  transferPlayback: MusicMutationProcedure<
    MusicInputs['transferPlayback'],
    MusicOutputs['transferPlayback']
  >;
  trashPlaylist: MusicMutationProcedure<
    MusicInputs['trashPlaylist'],
    MusicOutputs['trashPlaylist']
  >;
  trashedPlaylists: MusicQueryProcedure<
    MusicInputs['trashedPlaylists'],
    MusicOutputs['trashedPlaylists']
  >;
  undoMetadataEdit: MusicMutationProcedure<
    MusicInputs['undoMetadataEdit'],
    MusicOutputs['undoMetadataEdit']
  >;
  undoPlaylistSort: MusicMutationProcedure<
    MusicInputs['undoPlaylistSort'],
    MusicOutputs['undoPlaylistSort']
  >;
  updatePlaylistDetails: MusicMutationProcedure<
    MusicInputs['updatePlaylistDetails'],
    MusicOutputs['updatePlaylistDetails']
  >;
  updateSmartPlaylistRules: MusicMutationProcedure<
    MusicInputs['updateSmartPlaylistRules'],
    MusicOutputs['updateSmartPlaylistRules']
  >;
  updateSocialProfile: MusicMutationProcedure<
    MusicInputs['updateSocialProfile'],
    MusicOutputs['updateSocialProfile']
  >;
  updateTrackMetadata: MusicMutationProcedure<
    MusicInputs['updateTrackMetadata'],
    MusicOutputs['updateTrackMetadata']
  >;
  uploadToLibrary: MusicMutationProcedure<
    MusicInputs['uploadToLibrary'],
    MusicOutputs['uploadToLibrary']
  >;
  validateRemoteSource: MusicMutationProcedure<
    MusicInputs['validateRemoteSource'],
    MusicOutputs['validateRemoteSource']
  >;
  waveform: MusicQueryProcedure<MusicInputs['waveform'], MusicOutputs['waveform']>;
  wishlistCheck: MusicQueryProcedure<MusicInputs['wishlistCheck'], MusicOutputs['wishlistCheck']>;
  writeTrackTags: MusicMutationProcedure<
    MusicInputs['writeTrackTags'],
    MusicOutputs['writeTrackTags']
  >;
  youtubeMatch: MusicQueryProcedure<MusicInputs['youtubeMatch'], MusicOutputs['youtubeMatch']>;
}

export interface MusicClient {
  applyAutoTag: {
    mutate: (input: MusicInputs['applyAutoTag']) => Promise<MusicOutputs['applyAutoTag']>;
  };
  autoTagCandidates: {
    query: (input: MusicInputs['autoTagCandidates']) => Promise<MusicOutputs['autoTagCandidates']>;
  };
  automixPlan: {
    query: (input: MusicInputs['automixPlan']) => Promise<MusicOutputs['automixPlan']>;
  };
  autoplaySimilar: {
    query: (input: MusicInputs['autoplaySimilar']) => Promise<MusicOutputs['autoplaySimilar']>;
  };
  copyMovePlan: {
    query: (input: MusicInputs['copyMovePlan']) => Promise<MusicOutputs['copyMovePlan']>;
  };
  libraryRootStatus: {
    query: (input: MusicInputs['libraryRootStatus']) => Promise<MusicOutputs['libraryRootStatus']>;
  };
  playlists: { query: (input: MusicInputs['playlists']) => Promise<MusicOutputs['playlists']> };
  remoteResolve: {
    query: (input: MusicInputs['remoteResolve']) => Promise<MusicOutputs['remoteResolve']>;
  };
  scanHostFolder: {
    mutate: (input: MusicInputs['scanHostFolder']) => Promise<MusicOutputs['scanHostFolder']>;
  };
}

export interface MusicComposerItem {
  label: string;
  targetType: string;
  body: string;
}

export interface MusicHost {
  useSession: () => MusicSession;
  useMusicApi: () => MusicApi;
  useMusicClient: () => MusicClient;
  openPanel: (panelId: string) => void;
  sendToComposer: (item: MusicComposerItem) => void;
}

export type MusicPanelComponent = ComponentType<{ children?: ReactNode }>;
